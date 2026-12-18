'use strict';
/**
 * Gemini дуудлагын ГАНЦ цэг (webhook-ууд: lfs-telegram.js, meta-webhook.js).
 *
 * ЯАГААД ЭНЭ ФАЙЛ ГАРЧ ИРСЭН
 * Өмнө нь дуудлага бүр `gemini-2.0-flash` гэж моделийн нэрийг ХАТУУ бичиж,
 * нэг л fetch хийдэг байв (4 газар: lfs-telegram ×2, meta-webhook ×2).
 * Хоёр үр дагавар:
 *   · Google моделиудыг тогтмол зогсоодог. Нэр хүчингүй болоход бүх дуудлага
 *     404 болж, хэрэглэгч "⚠️ AI үйлчилгээ хариу алдаатай" гэж л харна.
 *   · Үнэгүй багц 503 "high demand" / 429-ийг байнга буцаадаг. Retry байхгүй
 *     тул ТҮР ЗУУРЫН алдаа ч шууд бүтэлгүйтэл болно.
 *
 * my-jarvis/scripts/ai.js-д энэ хоёрыг аль хэдийн шийдсэн (моделийн нэрийг
 * жагсаалтаас сонгох + retry + өөр модель рүү шилжих). Энд түүнийг
 * serverless-д тохируулж хөрвүүлэв.
 *
 * ГОЛ ЗӨРӨӨ: ai.js-ийн өгөөмөр retry (6 модель × 3 оролдлого × 4-12с хүлээлт)
 * serverless-д хэт урт тул `budgetMs` хугацааны төсөв барина.
 *
 * 2026-12-19 ЗАСВАР (бот өдөр бүр "⚠️ AI үйлчилгээ хариу алдаатай" гэж байсан):
 *   · Хэмжилтээр gemini-3.5..3.8-flash, gemini-flash-latest 60+ сек гацаж эсвэл
 *     503 буцааж байв. Жагсаалтын эхэнд эдгээр байсан тул бүх оролдлого тасардаг.
 *   · 3 пост (2500 токен) бичихэд ажилладаг модель ч ~13 сек зарцуулдаг, харин
 *     хуучин төсөв 8 сек, нэг оролдлого 4 сек байсан → ҮРГЭЛЖ "төсөв дууслаа".
 *   Засвар: найдвартай хоёр моделийг (PREFERRED) ЗЭРЭГ дуудаж, түрүүлж ирсэн
 *   хариуг авна; бүтэлгүйтвэл ердийн дарааллаар үргэлжилнэ. Урт дуудлагад том төсөв. Vercel fluid compute-ийн функц 300 сек хүртэл ажиллана.
 *
 * Модулийн хүрээний кеш (ALL / EXHAUSTED) нь халуун (warm) invocation
 * хооронд хадгалагдана — моделийн жагсаалтыг дуудлага бүрт дахин татахгүй.
 */

const fetch = require('node-fetch');

const API = 'https://generativelanguage.googleapis.com/v1beta';

// ── Моделийн сонголт (ai.js-ээс) — нэрийг хатуу бичихгүй ──────────
const SKIP = /embedding|aqa|image|tts|transcribe|live|lyria|banana|veo|imagen|deep-research|customtools|omni/;

function rank(name, tier) {
  if (SKIP.test(name)) return null;
  const isPro = /\bpro\b|-pro/.test(name), isLite = /lite/.test(name), isFlash = /flash/.test(name);
  if (!isPro && !isFlash) return null;
  const m   = name.match(/gemini-(\d+(?:\.\d+)?)/);
  const ver = m ? parseFloat(m[1]) : (/latest/.test(name) ? 99 : 0);
  const fit = tier === 'pro'
    ? (isPro ? 3 : (isFlash && !isLite ? 2 : 1))
    : ((isFlash && !isLite) ? 3 : (isLite ? 2 : 1));
  const stable = /preview|exp/.test(name) ? 0 : 1;
  // «-latest» нэрс хамгийн шинэ модель рүү зааж, квот нь түрүүлж дүүрдэг тул
  // тодорхой хувилбартайг нь ҮРГЭЛЖ түрүүлж оролдоно (ai.js-ийн туршилт).
  const explicit = m ? 50000 : 0;
  return fit * 100000 + explicit + ver * 10 + stable;
}

// Хэмжилтээр тогтвортой ажилласан моделиуд — жагсаалтад байвал ЭХЭНД оролдоно.
const PREFERRED = {
  pro:   [],
  // 2026-12-19 хэмжилт (3 пост, 2500 токен, 3 удаа): 3-flash-preview 3/3 ~12с,
  // 2.5-flash-lite 3/3 10-18с, 2.5-flash 3/3 удаа 503. 3.5+ ба -latest гацсан.
  flash: ['gemini-3-flash-preview', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'],
};

const FALLBACK = {
  pro:   ['gemini-pro-latest',   'gemini-2.5-pro'],
  flash: ['gemini-flash-latest', 'gemini-2.5-flash'],
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

let ALL = null;                    // моделийн жагсаалт (warm кеш)
const EXHAUSTED = new Set();       // 404 / квот дууссан модель

async function allModels(key, deadline) {
  if (ALL) return ALL;
  const left = deadline - Date.now();
  if (left < 1200) return [];       // төсөв хүрэхгүй — fallback нэрсээр үргэлжилнэ
  try {
    const ctrl  = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), Math.min(left, 3000));
    const r = await fetch(`${API}/models?key=${key}`, { signal: ctrl.signal });
    clearTimeout(timer);
    const d = await r.json();
    if (!r.ok) { console.warn('[AI] жагсаалт:', d?.error?.message || r.status); return []; }
    ALL = (d.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => String(m.name).replace(/^models\//, ''));
    return ALL;
  } catch (e) { console.warn('[AI] жагсаалт:', e.message); return []; }
}

async function pickModels(key, tier, deadline, n) {
  if (process.env.GEMINI_MODEL) return [process.env.GEMINI_MODEL];
  const all    = await allModels(key, deadline);
  const ranked = all.map(name => ({ name, r: rank(name, tier) }))
    .filter(x => x.r !== null).sort((a, b) => b.r - a.r).map(x => x.name);
  const pref   = (PREFERRED[tier] || []).filter(m => !all.length || all.includes(m));
  const list   = [...pref, ...ranked.filter(m => !pref.includes(m))].slice(0, n);
  return list.length ? list : (FALLBACK[tier] || FALLBACK.flash);
}

/**
 * Gemini-гээс текст гуйна.
 *
 * @param {object} opt
 * @param {string}  [opt.prompt]      — нэг хүсэлтийн текст
 * @param {Array}   [opt.contents]    — Gemini-ийн contents (олон эгнээ харилцаа)
 * @param {string}  [opt.system]      — системийн заавар
 * @param {number}  [opt.max_tokens]
 * @param {number}  [opt.temperature]
 * @param {Array}   [opt.tools]       — ж: [{ google_search: {} }]
 * @param {'pro'|'flash'} [opt.tier]
 * @param {number}  [opt.budgetMs]    — БҮХ оролдлогод зарцуулах дээд хугацаа
 * @param {number}  [opt.perTryMs]    — нэг оролдлогын дээд хугацаа (анхдагч 4000)
 * @returns {Promise<{text?:string, error?:{message:string}}>}
 */
async function askGemini(opt = {}) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { error: { message: 'GEMINI_API_KEY тохиргоогүй' } };

  const contents = opt.contents
    || (opt.prompt ? [{ role: 'user', parts: [{ text: String(opt.prompt) }] }] : []);
  if (!contents.length) return { error: { message: 'хоосон хүсэлт' } };

  const tier     = opt.tier === 'pro' ? 'pro' : 'flash';
  const deadline = Date.now() + (opt.budgetMs ?? 8000);
  // Оролдлого бүрийн дээд хугацаа. Нийт төсвөөр нь тасалбал ГАЦСАН нэг
  // хүсэлт төсвийг бүхэлд нь зоож, өөр модель рүү шилжих зай үлдэхгүй.
  const perTry   = opt.perTryMs ?? 4000;
  const models   = await pickModels(key, tier, deadline, 4);

  const bodyFor = (model) => {
    const isFlash = /flash/.test(model);
    const gen = { temperature: opt.temperature ?? 0.7 };
    if (opt.max_tokens) {
      // Шинэ моделиуд дотроо «боддог» тул гаралтын төсөв хүрэхгүй бол харагдах
      // текст үлдэхгүй (MAX_TOKENS). flash-д бодолтыг унтраана, pro-д төсвийг өргөнө.
      gen.maxOutputTokens = isFlash ? opt.max_tokens : Math.max(4096, opt.max_tokens * 4);
    }
    // google_search grounding нь бодолт шаардаж болзошгүй тул tools байвал хөндөхгүй.
    if (isFlash && !opt.tools) gen.thinkingConfig = { thinkingBudget: 0 };
    return JSON.stringify({
      contents,
      ...(opt.system ? { systemInstruction: { parts: [{ text: opt.system }] } } : {}),
      ...(opt.tools  ? { tools: opt.tools } : {}),
      generationConfig: gen,
    });
  };

  let last = 'тодорхойгүй алдаа';

  // Нэг оролдлого: { text } эсвэл { status, msg }
  const attempt = async (model, ms) => {
    try {
      const ctrl  = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), ms);
      const r = await fetch(`${API}/models/${model}:generateContent?key=${key}`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    bodyFor(model),
        signal:  ctrl.signal,
      });
      clearTimeout(timer);
      const d = await r.json();
      if (r.ok) {
        const parts = d.candidates?.[0]?.content?.parts || [];
        const text  = parts.filter(p => p && !p.thought && p.text).map(p => p.text).join('').trim();
        // MAX_TOKENS = текст дутуу тасарсан (JSON эвдэрнэ) — бүрэн хариуг илүүд үзнэ
        if (text) return { text, truncated: d.candidates?.[0]?.finishReason === 'MAX_TOKENS' };
        return { status: 0, msg: `${model}: хоосон (${d.promptFeedback?.blockReason || d.candidates?.[0]?.finishReason || '?'})` };
      }
      return { status: r.status, msg: `${model} → ${r.status}: ${(d?.error?.message || '').slice(0, 120)}` };
    } catch (e) {
      return { status: -1, msg: `${model}: ${e.message}` };
    }
  };

  // Боломжгүй модель эсвэл квот дууссан — дахин оролдох нь нэмэргүй
  const markDead = (model, res) => {
    if (res.status === 404 || (res.status === 429 && /quota/i.test(res.msg))) {
      EXHAUSTED.add(model);
      console.warn(`[AI] ${model}: ${res.status === 404 ? 'боломжгүй' : 'квот дууслаа'}`);
    }
  };

  // 1) Hedge: эхний хоёр моделийг зэрэг дуудаж, түрүүлж амжилттай ирснийг авна.
  //    Үнэгүй багцын модель бүр хааяа 503/гацдаг тул нэгийг хүлээх нь эрсдэлтэй.
  const live  = models.filter(m => !EXHAUSTED.has(m));
  const hedge = opt.tools ? [] : live.slice(0, 2);
  if (hedge.length === 2) {
    const ms = Math.min(deadline - Date.now(), perTry);
    const results = await new Promise(resolve => {
      const out = []; let done = 0;
      hedge.forEach((m, i) => attempt(m, ms).then(res => {
        out[i] = res; done++;
        if (res.text && !res.truncated) resolve([res]);   // эхний бүрэн хариу
        else if (done === hedge.length) resolve(out);
      }));
    });
    const full = results.find(r => r?.text && !r.truncated);
    if (full) return { text: full.text };
    const cut = results.find(r => r?.text);
    if (cut) { console.warn('[AI] дутуу (MAX_TOKENS) хариуг ашиглав'); return { text: cut.text }; }
    results.forEach((res, i) => { if (res) { markDead(hedge[i], res); last = res.msg; } });
  }

  // 2) Ердийн дараалал: модель бүрт хэдэн оролдлого, түр алдаанд богино backoff
  for (const model of live) {
    if (EXHAUSTED.has(model)) continue;
    const tries = hedge.includes(model) ? 1 : 2;   // hedge-д нэг удаа оролдсон
    for (let i = 0; i < tries; i++) {
      const left = deadline - Date.now();
      if (left < 800) { last = 'хугацааны төсөв дууслаа'; break; }
      const res = await attempt(model, Math.min(left, perTry));
      if (res.text) return { text: res.text };
      last = res.msg;
      markDead(model, res);
      if (EXHAUSTED.has(model) || res.status === 0) break;      // хоосон хариу — дахин оролдох нэмэргүй
      if (res.status === 503 || res.status === 429 || res.status === -1) { await sleep(600 * (i + 1)); continue; }
      break;
    }
  }

  console.warn('[AI]', last);
  return { error: { message: last } };
}

module.exports = { askGemini };
