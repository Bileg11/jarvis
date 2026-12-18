// JARVIS Chat Proxy — Vercel serverless function
// gemini.js: fetch(`${proxy}/chat`, ...) → GitHub Models (Azure) relay
//
// Энэ нь webhook/server.js-ийн POST /chat логикийн stateless хувилбар.
// Cron/Telegram бот энд БАЙХГҮЙ — зөвхөн chat relay (Vercel function богино настай).
//
// ENV (Vercel → Project → Settings → Environment Variables):
//   GEMINI_API_KEY    — Google AI Studio-гийн ҮНЭГҮЙ түлхүүр               [ЗААВАЛ]
//   CHAT_SECRET       — x-jarvis-secret header шалгалт                     [сонголт]
//   CORS_ORIGIN       — default '*'                                        [сонголт]
//
// ТЭМДЭГЛЭЛ (2026-11): GitHub Models (models.inference.ai.azure.com) үйлчилгээ
// 2026-07-30-нд БҮРМӨСӨН хаагдсан — DNS нь ч байхгүй. Тиймээс Gemini цорын
// ганц нийлүүлэгч болов. GEMINI_API_KEY байхгүй бол ойлгомжтой алдаа буцаана.

// Боломжтой моделийг нэг удаа тодорхойлж кэшлэнэ.
// (Загварын нэрс үе үе өөрчлөгддөг тул хатуу бичихгүй.)
// ── Моделийн сонголт — нэрийг хатуу бичихгүй, боломжтойгоос нь эрэмбэлнэ ──
// tier: 'pro'   — чухал ажил (HSK бичвэр шалгах, даалгавар зохиох)
//       'flash' — энгийн чат, зөвлөгөө
const SKIP_MODEL = /embedding|aqa|image|tts|transcribe|live|lyria|banana|veo|imagen|deep-research|customtools|omni/;
const FALLBACK = { pro: ['gemini-pro-latest', 'gemini-2.5-pro'], flash: ['gemini-flash-latest', 'gemini-2.5-flash'] };
let MODEL_CACHE = null;   // бүх боломжит моделийн түүхий жагсаалт
// Квот дууссан (429) моделийг 10 минут алгасна — эс бөгөөс дуудлага бүр
// 20+ секунд дэмий хүлээнэ. Өмнө нь үүрд алгасдаг байсан тул халуун Vercel
// функц минутын хязгаарт нэг хүрмэгц сайн моделиудаа бүр мөсөн орхидог байв.
// 404 (энэ түлхүүрт байхгүй модель) бол үүрд.
const EXHAUSTED = new Map();   // model → хэзээ хүртэл алгасах (ms)
const isExhausted = m => { const t = EXHAUSTED.get(m); if (t === undefined) return false; if (Date.now() < t) return true; EXHAUSTED.delete(m); return false; };

const sleep = ms => new Promise(r => setTimeout(r, ms));

function rankModel(name, tier) {
  if (SKIP_MODEL.test(name)) return null;
  const isPro = /\bpro\b|-pro/.test(name), isLite = /lite/.test(name), isFlash = /flash/.test(name);
  if (!isPro && !isFlash) return null;
  const m = name.match(/gemini-(\d+(?:\.\d+)?)/);
  const ver = m ? parseFloat(m[1]) : (/latest/.test(name) ? 99 : 0);
  const fit = tier === 'pro'
    ? (isPro ? 3 : (isFlash && !isLite ? 2 : 1))
    : ((isFlash && !isLite) ? 3 : (isLite ? 2 : 1));
  const stable = /preview|exp/.test(name) ? 0 : 1;
  // Эрэмбийн дараалал: ажлын төрөлд тохирох → тодорхой хувилбартай →
  // шинэ хувилбар → тогтвортой.
  // «-latest» нэрс нь хамгийн шинэ модель рүү зааж, квот нь түрүүлж дүүрдэг
  // (туршилтаар: flash-latest 429 байхад 3.6-flash ажиллаж байв), тиймээс
  // тодорхой хувилбартайг нь ҮРГЭЛЖ түрүүлж оролдоно.
  const explicit = m ? 50000 : 0;
  return fit * 100000 + explicit + ver * 10 + stable;
}

async function allModels(key) {
  if (MODEL_CACHE) return MODEL_CACHE;
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
    const d = await r.json();
    if (!r.ok) return { error: d?.error?.message || `models list ${r.status}` };
    MODEL_CACHE = (d.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => String(m.name).replace(/^models\//, ''));
    return MODEL_CACHE;
  } catch (e) { return { error: e.message }; }
}

async function pickModels(key, tier) {
  if (process.env.GEMINI_MODEL) return [process.env.GEMINI_MODEL];
  const all = await allModels(key);
  if (all.error) return all;
  const list = all.map(name => ({ name, r: rankModel(name, tier) }))
    .filter(x => x.r !== null).sort((a, b) => b.r - a.r).slice(0, 6).map(x => x.name);
  return list.length ? list : (FALLBACK[tier] || FALLBACK.flash);
}

// Амжилттай бол OpenAI хэлбэрийн хариу, бүтэлгүйтвэл {error} буцаана.
async function tryGemini(body) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { error: 'GEMINI_API_KEY байхгүй' };

  const tier = body?.tier === 'pro' ? 'pro' : 'flash';
  const models = await pickModels(key, tier);
  if (models.error) return { error: 'Модель сонгох: ' + models.error };

  const msgs = body?.messages || [];
  const sys  = msgs.filter(m => m.role === 'system').map(m => m.content).join('\n');
  const contents = msgs.filter(m => m.role !== 'system')
    .map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content || '') }] }));
  while (contents.length && contents[0].role === 'model') contents.shift();
  if (!contents.length) return { error: 'Мессеж хоосон' };

  // ШИНЭ МОДЕЛИУД «БОДДОГ»: дотоод бодолт нь гаралтын төсвийг идээд
  // харагдах текст үлдэхгүй болдог (finishReason = MAX_TOKENS).
  // · flash — бодолтыг унтрааж, бүх төсвийг хариуд нь өгнө
  // · pro   — бодолт нь чанарын гол давуу тал тул үлдээж, төсвийг нь өргөжүүлнэ
  const want = Math.max(256, body?.max_tokens ?? 800);
  // body.thinking (0–2048): flash-д бага зэрэг бодох төсөв. Өгөөгүй бол 0 (хуучин зан төлөв).
  const think = Math.max(0, Math.min(2048, Number(body?.thinking) || 0));
  // Бодолтыг МОДЕЛЬ тус бүрээр шийднэ — pro хүсэлт flash рүү унахад
  // бодолт асаалттай үлдэж хариу хоосон ирдэг байв.
  const payloadFor = (model) => {
    const isFlash = /flash/.test(model);
    const gen = {
      temperature: body?.temperature ?? 0.8,
      maxOutputTokens: isFlash ? want + think : Math.max(4096, want * 4),
    };
    if (isFlash) gen.thinkingConfig = { thinkingBudget: think };
    return JSON.stringify({
      systemInstruction: sys ? { parts: [{ text: sys }] } : undefined,
      contents, generationConfig: gen,
    });
  };

  // Модель бүрийг 2 удаа оролдоно; 503/429 (сервер завгүй) бол дараагийн модель рүү
  // Vercel функц тасрахаас өмнө заавал хариу буцаахын тулд цагийн төсөвтэй
  const DEADLINE = Date.now() + 45000;
  let last = 'тодорхойгүй';
  const trail = [];   // модель бүрийн үр дүн — оношлоход
  for (const model of models) {
    if (isExhausted(model)) continue;
    if (Date.now() > DEADLINE) { last = 'цаг дууслаа: ' + last; break; }
    for (let attempt = 0; attempt < 2; attempt++) {
      if (Date.now() > DEADLINE) break;
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
        // Нэг дуудлага гацвал бүх хугацааг идэхгүйн тулд дуудлага бүрт хязгаар.
        // Бодолттой урт хариу 30 сек хүртэл үргэлжилдэг тул 28 сек.
        const left = Math.max(3000, Math.min(28000, DEADLINE - Date.now()));
        const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payloadFor(model), signal: AbortSignal.timeout(left) });
        const d = await r.json();
        if (r.ok) {
          const parts = d.candidates?.[0]?.content?.parts || [];
          const text = parts.filter(p => p && !p.thought && p.text).map(p => p.text).join('').trim();
          if (text) return { choices: [{ message: { role: 'assistant', content: text } }], _model: model };
          last = `${model}: хоосон (${d.promptFeedback?.blockReason || d.candidates?.[0]?.finishReason || '?'})`;
          trail.push(last);
          break;   // блоклогдсон бол дахин оролдох утгагүй
        }
        const msg = d?.error?.message || '';
        last = `${model} → ${r.status}: ${msg.slice(0, 120)}`;
        trail.push(last);
        // 404 = энэ түлхүүрт боломжгүй модель, 429+quota = квот дууссан
        if (r.status === 404) { EXHAUSTED.set(model, Infinity); break; }
        if (r.status === 429 && /quota/i.test(msg)) { EXHAUSTED.set(model, Date.now() + 10 * 60000); break; }
        if (r.status === 503 || r.status === 429) { await sleep(attempt ? 2000 : 1000); continue; }
        break;     // бусад алдаанд дараагийн модель рүү
      } catch (e) {
        last = `${model}: ${e.message}`; trail.push(last);
        // Хугацаа хэтэрсэн модельд дахин 28 сек өгөхгүй — шууд дараагийн модель рүү
        if (e.name === 'TimeoutError' || e.name === 'AbortError') break;
        await sleep(500);
      }
    }
  }
  return { error: last, trail };
}

module.exports = async (req, res) => {
  const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
  res.setHeader('Access-Control-Allow-Origin', CORS_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-jarvis-secret');

  if (req.method === 'OPTIONS') return res.status(204).end();

  // GET → оношлогоо: энэ түлхүүр ямар моделиудад хүрч байгааг харуулна
  if (req.method === 'GET') {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return res.status(503).json({ error: 'GEMINI_API_KEY байхгүй' });
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
      const d = await r.json();
      if (!r.ok) return res.status(r.status).json({ error: d?.error?.message || 'models list' });
      const list = (d.models || [])
        .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map(m => ({
          name: String(m.name).replace(/^models\//, ''),
          in: m.inputTokenLimit, out: m.outputTokenLimit,
        }));
      return res.json({
        count: list.length,
        pro:   await pickModels(key, 'pro'),
        flash: await pickModels(key, 'flash'),
        models: list,
      });
    } catch (e) { return res.status(502).json({ error: e.message }); }
  }

  if (req.method !== 'POST')   return res.status(405).json({ error: 'POST only' });

  // Secret header auth (сонголт)
  const CHAT_SECRET = process.env.CHAT_SECRET;
  if (CHAT_SECRET && req.headers['x-jarvis-secret'] !== CHAT_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Vercel req.body аль хэдийн parse хийсэн байх ёстой; эс бөгөөс гараар уншина
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  if (!body) body = {};

  // ── ABUSE / COST GUARDRAILS ──────────────────────────────────────
  // Нээлттэй proxy тул нэг хүн token-ыг шавхахаас сэргийлнэ.
  const msgs = Array.isArray(body.messages) ? body.messages : null;
  if (!msgs || msgs.length === 0) return res.status(400).json({ error: 'messages шаардлагатай' });
  if (msgs.length > 50)           return res.status(400).json({ error: 'Хэт олон мессеж (>50)' });
  const totalChars = msgs.reduce((n, m) => n + ((m && typeof m.content === 'string') ? m.content.length : 0), 0);
  if (totalChars > 40000)         return res.status(413).json({ error: 'Агуулга хэт урт (>40k тэмдэгт)' });
  body.max_tokens = typeof body.max_tokens === 'number' ? Math.min(body.max_tokens, 1500) : 800;

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: 'AI түлхүүр тохируулаагүй',
      detail: 'GEMINI_API_KEY байхгүй. Google AI Studio-гоос ҮНЭГҮЙ түлхүүр авч ' +
              'GitHub secret-д GEMINI_API_KEY нэрээр нэмээд "Sync Secrets to Vercel" ажлыг ажиллуул.',
    });
  }

  try {
    const g = await tryGemini(body);
    if (g && !g.error) return res.json(g);
    return res.status(502).json({ error: 'AI хариу өгсөнгүй', detail: g?.error || 'тодорхойгүй', trail: g?.trail });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
};
