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
 *   Засвар: найдвартай моделийг (PREFERRED) түрүүлж оролдоно, урт дуудлагад
 *   том төсөв өгнө. Vercel fluid compute-ийн функц 300 сек хүртэл ажиллана.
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
  flash: ['gemini-2.5-flash', 'gemini-3-flash-preview'],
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

  for (const model of models) {
    if (EXHAUSTED.has(model)) continue;

    for (let i = 0; i < 3; i++) {
      const left = deadline - Date.now();
      if (left < 800) { last = 'хугацааны төсөв дууслаа'; break; }

      try {
        const ctrl  = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), Math.min(left, perTry));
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
          if (text) return { text };
          last = `${model}: хоосон (${d.promptFeedback?.blockReason || d.candidates?.[0]?.finishReason || '?'})`;
          break;   // хоосон хариу — дахин оролдох нь нэмэргүй
        }

        const msg = d?.error?.message || '';
        last = `${model} → ${r.status}: ${msg.slice(0, 120)}`;

        // Боломжгүй модель эсвэл квот дууссан — хүлээгээд нэмэргүй, дараагийнх руу
        if (r.status === 404 || (r.status === 429 && /quota/i.test(msg))) {
          EXHAUSTED.add(model);
          console.warn(`[AI] ${model}: ${r.status === 404 ? 'боломжгүй' : 'квот дууслаа'}, дараагийнх руу`);
          break;
        }
        // Түр зуурын дүүргэлт — хурдан backoff (serverless тул ai.js-ийн 4-12с биш)
        if (r.status === 503 || r.status === 429) { await sleep(600 * (i + 1)); continue; }
        break;
      } catch (e) {
        last = `${model}: ${e.message}`;
        if (Date.now() > deadline - 800) break;
        await sleep(400 * (i + 1));
      }
    }
  }

  console.warn('[AI]', last);
  return { error: { message: last } };
}

module.exports = { askGemini };
