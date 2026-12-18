#!/usr/bin/env node
// ---------------------------------------------------------------------------
// lfs/generate.js
// Gemini (free tier)-ээр LFS-ийн шинэ пост үүсгэнэ. Carousel эсвэл 3D Reel.
//
//   node lfs/generate.js                     # өнөөдрийн ээлжээр (carousel/reel)
//   node lfs/generate.js --kind reel
//   node lfs/generate.js --fact prep-money --kind carousel
//   node lfs/generate.js --offline           # Gemini-гүйгээр, баримтаас шууд угсарна
//
// ЧУХАЛ ДҮРЭМ:
//   Gemini шинэ БАРИМТ зохиохыг хориглоно. Түүнд зөвхөн lfs/data/facts.json
//   дээрх бодит мөрүүдийг өгч, тэдгээрийг нь ХУРААНГУЙЛЖ бичүүл гэж даалгана.
//   Үнэ, багцын мэдээлэл Gemini-д ОГТ дамжихгүй: packages.js-ээс рендер дээр
//   шууд ордог (lfs_package слайд).
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

import { sanitizeDeep, hasLongDash, noEmDash } from '../src/text.js';
import { loadFacts } from './facts.js';
import { allowedPhotos } from './render.js';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const API_KEY = process.env.GEMINI_API_KEY;
const MODELS = [
  process.env.GEMINI_MODEL,
  'gemini-2.5-flash',
  'gemini-flash-latest',
].filter(Boolean);

const DAY = Math.floor(Date.now() / 86_400_000);

/* ------------------------------------------------------------- сонголт --- */
/** Өдрөөр ээлжилнэ: тэгш өдөр carousel, сондгой өдөр reel. */
export function kindOfTheDay() {
  return DAY % 2 === 0 ? 'carousel' : 'reel';
}

function pickFact(facts, factId) {
  const list = facts.facts.topics;
  if (factId) {
    const f = list.find((t) => t.id === factId);
    if (!f) throw new Error(`"${factId}" гэсэн баримт facts.json дээр алга. Боломжит: ${list.map((t) => t.id).join(', ')}`);
    return f;
  }
  return list[DAY % list.length];
}

/**
 * Брэндийн дүрэм: 5 постын 4 нь юу ч зардаггүй, 1 нь л LFS-ийн үйлчилгээг дурдана.
 * Тиймээс багцын слайд 5 хоногт нэг л удаа орно.
 */
export function sellToday() {
  return DAY % 5 === 0;
}

/** Багцыг ээлжлүүлж сонгоно (идэвхтэй багцуудаас). */
function pickPackageId(facts) {
  const active = facts.packages.PACKAGES.filter((p) => p.active !== false);
  return active[DAY % active.length].id;
}

function pickPhoto(facts, group) {
  const photos = allowedPhotos(facts).filter((p) => !group || p.group === group);
  const pool = photos.length ? photos : allowedPhotos(facts);
  return pool[DAY % pool.length].url;
}

/** Урт тайлбараас эхний бүтэн өгүүлбэрийг хадмалд багтаахаар таслана. */
function firstSentence(text, max = 72) {
  let t = noEmDash(String(text).trim());
  const dot = t.search(/[.!?](\s|$)/);
  if (dot > 0 && dot + 1 <= max) t = t.slice(0, dot + 1);
  if (t.length > max) {
    const cut = t.slice(0, max);
    // Таслал дээр тасалбал өгүүлбэр бүтэн сонсогдоно, дунд үг дээр таслахгүй.
    const comma = cut.lastIndexOf(',');
    const space = cut.lastIndexOf(' ');
    const at = comma > max * 0.5 ? comma : space;
    t = cut.slice(0, at).replace(/[,:;]$/, '') + '.';
  }
  return t;
}

/* ------------------------------------------------------- offline угсрагч - */
/** Gemini байхгүй/ажиллахгүй үед баримтаас шууд пост угсарна. 0 эрсдэлтэй. */
export function buildOffline(facts, fact, kind) {
  const pkgId = pickPackageId(facts);
  const slug = `lfs-${fact.id}-${kind}`;
  const hashtags = ['#шанхай', '#хятад', '#аялал', '#lfsshanghai', '#shanghai'];

  if (kind === 'reel') {
    const scene = fact.id.startsWith('student') || fact.id.startsWith('apartment') ? 'room' : 'airport';
    const fillers = ['Тэгээд?', 'Өөр юу хэрэгтэй вэ?', 'Өө, тийм үү?', 'Бас юу анхаарах вэ?'];
    const lines = [{ who: 'A', text: 'Шанхай явах гэж байна. Юу бэлдэх вэ?' }];
    for (const [i, it] of (fact.items ?? []).slice(0, 4).entries()) {
      if (i > 0) lines.push({ who: 'A', text: fillers[(i - 1) % fillers.length] });
      lines.push({ who: 'B', text: firstSentence(it.text ?? it.title ?? '') });
    }
    lines.push({ who: 'A', text: 'Ойлголоо. Урьдчилж бэлдэх нь дээр юм байна.' });
    return {
      meta: {
        kind: 'reel', slug, brand: 'lfsshanghai.com', series: fact.series, factId: fact.id,
        caption: `${fact.title}.\n\nДэлгэрэнгүй мэдээлэл авахыг хүсвэл "1" гээд коммент бичээрэй\nlfsshanghai.com`,
        hashtags,
      },
      reel: {
        scene,
        hud: fact.series,
        lines: timeLines(lines),
        outro: { title: 'Шанхайд хэрэгтэй бүхэн НЭГ ДОР', sub: 'lfsshanghai.com' },
      },
    };
  }

  const items = fact.items ?? [];
  const chunks = [];
  for (let i = 0; i < items.length; i += 3) chunks.push(items.slice(i, i + 3));

  const slides = [
    {
      type: 'lfs_cover',
      bg: pickPhoto(facts, 'city'),
      series: fact.series,
      title: fact.title,
      sub: 'Эх сурвалж: lfsshanghai.com',
      cta: 'ЦААШ ГҮЙЛГЭЭРЭЙ',
    },
  ];
  let n = 1;
  for (const chunk of chunks.slice(0, 3)) {
    slides.push({
      type: fact.kind === 'checklist' ? 'lfs_checklist' : 'lfs_tips',
      series: fact.series,
      title: fact.title,
      items: chunk.map((it) => ({ n: n++, title: it.title, text: it.text })),
    });
  }
  if (sellToday()) slides.push({ type: 'lfs_package', packageId: pkgId });
  slides.push({ type: 'lfs_cta' });

  return {
    meta: {
      kind: 'carousel', slug, brand: 'lfsshanghai.com', theme: 'lfs',
      series: fact.series, factId: fact.id,
      caption: `${fact.title}.\n\nДэлгэрэнгүй мэдээлэл авахыг хүсвэл "1" гээд коммент бичээрэй\nlfsshanghai.com`,
      hashtags,
    },
    slides,
  };
}

/* -------------------------------------------------------------- prompt --- */
const STYLE_RULES = `ХЭЛНИЙ ДҮРЭМ (LFS брэнд):
- Жинхэнэ монгол хүн бичсэн мэт сонсогд. Орчуулга маягийн өгүүлбэр бүү бич.
- УРТ ЗУРААС (—, –) ОГТ бүү хэрэглэ. Цэг эсвэл таслал хэрэглэ.
- Богино өгүүлбэр. Нэг слайдад нэг санаа.
- Дизайн дотор emoji бүү хэрэглэ.
- "хамгийн шилдэг", "хамгийн сайн" гэх хоосон магтаал бүү бич.
- Үнэ, хувь, шинэ тоо ОГТ бүү нэм. Доор өгсөн баримтад байгаа тоог л хэрэглэ.
- Баталгаа, эмчилгээний үр дүн амлахгүй.`;

function carouselPrompt(fact) {
  const facts = (fact.items ?? [])
    .map((it, i) => `${i + 1}. ${it.title ? it.title + ': ' : ''}${it.text ?? ''}`)
    .join('\n');

  return `Чи бол LFS Shanghai (lfsshanghai.com) хуудасны монгол контент зохиогч.
Уншигчид: Шанхай руу эмчилгээ, аялал, сургуулиар явах 28-50 насны монголчууд.

ЦУВРАЛ: ${fact.series}
СЭДЭВ: ${fact.title}

ЗӨВХӨН ДООРХ БАРИМТУУДЫГ АШИГЛА. Шинэ баримт, шинэ тоо нэмэхийг ХАТУУ ХОРИГЛОНО:
${facts}

${STYLE_RULES}

Instagram carousel-ийн агуулгыг ЗӨВХӨН JSON хэлбэрээр буцаа:
{
  "title": "6-9 үгтэй нүүр гарчиг, нэг гол үгийг {{давхар хаалтанд}} бич",
  "sub": "нэг богино өгүүлбэр",
  "groups": [
    { "title": "хэсгийн гарчиг, нэг гол үгийг {{хаалтанд}}",
      "items": [ { "title": "1-3 үг", "text": "дээрх баримтын нэгийг 12 үгэнд багтаан бич" } ] }
  ],
  "caption": "Instagram тайлбар. 2-3 мөр. Эхний мөр нь дэгээ асуулт. Төгсгөлд нь: Дэлгэрэнгүй мэдээлэл авахыг хүсвэл \\"1\\" гээд коммент бичээрэй",
  "hashtags": ["#шанхай", "... нийт 5-8 ширхэг, монгол болон англи холимог"]
}

groups нь 2 эсвэл 3 ширхэг, тус бүр 3 item. Нийт item нь дээрх баримтын тооноос хэтрэхгүй.
ЗӨВХӨН JSON буца. Markdown код блок бүү нэм.`;
}

function reelPrompt(fact, scene) {
  const facts = (fact.items ?? [])
    .map((it, i) => `${i + 1}. ${it.title ? it.title + ': ' : ''}${it.text ?? ''}`)
    .join('\n');

  const sceneMn = {
    airport: 'Пудун нисэх буудалд дөнгөж буусан',
    city: 'Шанхайн төвд, цамхгуудын дэргэд',
    room: 'түрээсийн өрөөнд, чемодантай',
  }[scene];

  return `Чи бол LFS Shanghai-ийн 3D reel-ийн зохиолч.
Хоёр монгол хүн (А ба Б) ${sceneMn} байж, Шанхай явах тухай ярилцана.
Энэ бол 15-30 секундын богино, хөнгөн хошин, итгэл төрүүлэх яриа.

ЦУВРАЛ: ${fact.series}
СЭДЭВ: ${fact.title}

ЗӨВХӨН ДООРХ БАРИМТУУДЫГ АШИГЛА. Шинэ баримт, шинэ тоо нэмэхийг ХАТУУ ХОРИГЛОНО:
${facts}

${STYLE_RULES}
- Хадмал болох тул мөр бүр 9 үгээс богино байна.
- А нь асууж, эргэлзэж байгаа хүн. Б нь Шанхайг мэддэг, тайван хүн.
- Сүүлийн мөр нь нааштай, инээмсэглэм төгсгөл.
- Зар сурталчилгаа бүү хий. LFS-ийн нэр яриан дотор ОРОХГҮЙ.

ЗӨВХӨН JSON буца:
{
  "lines": [ { "who": "A", "text": "мөрийн текст" } ],
  "caption": "Instagram тайлбар. 2-3 мөр. Төгсгөлд нь: Дэлгэрэнгүй мэдээлэл авахыг хүсвэл \\"1\\" гээд коммент бичээрэй",
  "hashtags": ["#шанхай", "... 5-8 ширхэг"]
}

lines нь 6-аас 9 мөр. who нь зөвхөн "A" эсвэл "B". Markdown код блок бүү нэм.`;
}

/* ---------------------------------------------------------------- API ---- */
async function callGemini(model, prompt) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.9,
        topP: 0.95,
        maxOutputTokens: 3072,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${model}: HTTP ${res.status} ${(await res.text()).slice(0, 240)}`);
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
  if (!text.trim()) throw new Error(`Gemini ${model}: хоосон хариу.`);
  return text;
}

function parseJsonLoose(text) {
  let t = text.trim();
  if (t.startsWith('```')) t = t.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '');
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a > 0 || b < t.length - 1) t = t.slice(a, b + 1);
  return JSON.parse(t);
}

async function askGemini(prompt, validate) {
  let lastErr = null;
  for (const model of MODELS) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        console.log(`  Gemini: ${model} (оролдлого ${attempt})`);
        const parsed = parseJsonLoose(await callGemini(model, prompt));
        const problems = validate(parsed);
        if (problems.length) throw new Error('Буруу бүтэц: ' + problems.join('; '));
        return parsed;
      } catch (e) {
        lastErr = e;
        console.log('    ! ' + String(e.message).slice(0, 170));
        if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 4000));
      }
    }
  }
  throw lastErr ?? new Error('Gemini хариу өгсөнгүй.');
}

/* ---------------------------------------------------- угсрах (Gemini-тэй) */
function buildCarousel(facts, fact, ai) {
  const pkgId = pickPackageId(facts);
  const slides = [
    {
      type: 'lfs_cover',
      bg: pickPhoto(facts, 'city'),
      series: fact.series,
      title: ai.title,
      sub: ai.sub,
      cta: 'ЦААШ ГҮЙЛГЭЭРЭЙ',
    },
  ];
  let n = 1;
  for (const g of (ai.groups ?? []).slice(0, 3)) {
    slides.push({
      type: fact.kind === 'checklist' ? 'lfs_checklist' : 'lfs_tips',
      series: fact.series,
      title: g.title,
      items: (g.items ?? []).slice(0, 3).map((it) => ({ n: n++, title: it.title, text: it.text })),
    });
  }
  if (sellToday()) slides.push({ type: 'lfs_package', packageId: pkgId });
  slides.push({ type: 'lfs_cta' });

  return {
    meta: {
      kind: 'carousel',
      slug: `lfs-${fact.id}`,
      brand: 'lfsshanghai.com',
      theme: 'lfs',
      series: fact.series,
      factId: fact.id,
      caption: ai.caption,
      hashtags: ai.hashtags,
    },
    slides,
  };
}

/** Яриаг 15-30 секундэд багтаана. Үгийн тооноос хугацааг тооцно. */
function timeLines(lines) {
  const out = lines.map((l) => {
    const words = String(l.text).trim().split(/\s+/).length;
    return { who: l.who === 'B' ? 'B' : 'A', text: l.text, dur: Math.min(4.2, Math.max(1.9, 0.72 * words + 0.7)) };
  });
  const OUTRO = 3;
  // 30 сек яг дээр нь тааруулбал бөөрөнхийлөлтөөс болж 30.0-30.1 сек гарч,
  // Remotion (900 кадр) болон verify.js (>30) хоёр хаадаг. Тиймээс 28 сек-т багтаана.
  const MAX_TOTAL = 28;
  let total = out.reduce((n, l) => n + l.dur, 0) + OUTRO;
  if (total > MAX_TOTAL) {
    const k = (MAX_TOTAL - OUTRO) / (total - OUTRO);
    out.forEach((l) => { l.dur = Math.floor(l.dur * k * 100) / 100; });
    total = MAX_TOTAL;
  }
  if (total < 15) {
    const k = (15 - OUTRO) / (total - OUTRO);
    out.forEach((l) => { l.dur = Math.round(Math.min(4.2, l.dur * k) * 100) / 100; });
  }
  return out;
}

function buildReel(facts, fact, ai, scene) {
  return {
    meta: {
      kind: 'reel',
      slug: `lfs-${fact.id}-reel`,
      brand: 'lfsshanghai.com',
      series: fact.series,
      factId: fact.id,
      caption: ai.caption,
      hashtags: ai.hashtags,
    },
    reel: {
      scene,
      hud: fact.series,
      lines: timeLines(ai.lines ?? []),
      outro: { title: 'Шанхайд хэрэгтэй бүхэн НЭГ ДОР', sub: 'lfsshanghai.com' },
    },
  };
}

/* ---------------------------------------------------------------- main --- */
function parseArgs(argv) {
  const get = (f) => {
    const i = argv.indexOf(f);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  return {
    kind: (get('--kind') ?? process.env.KIND ?? 'auto').trim(),
    factId: get('--fact') ?? process.env.FACT_ID ?? '',
    scene: get('--scene') ?? process.env.SCENE ?? '',
    out: get('--out') ?? 'lfs/post.json',
    offline: argv.includes('--offline'),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let kind = args.kind === 'auto' ? kindOfTheDay() : args.kind;
  if (!['carousel', 'reel'].includes(kind)) {
    console.error(`Танихгүй kind: "${kind}". Боломжит: carousel, reel, auto`);
    process.exit(1);
  }

  const facts = await loadFacts();
  facts.notes.forEach((n) => console.log('  i ' + n));
  const fact = pickFact(facts, args.factId);
  const scene = args.scene || (fact.id.startsWith('apartment') || fact.id.startsWith('student') ? 'room' : 'airport');

  console.log(`Төрөл: ${kind}`);
  console.log(`Баримт: ${fact.id}  (${fact.series} · ${fact.title})`);
  console.log(`Эх сурвалж: lfsshanghai.com/${fact.source}`);
  if (kind === 'carousel') {
    console.log(`Багцын слайд: ${sellToday() ? 'ОРНО (5 хоногт нэг удаа)' : 'ОРОХГҮЙ, зар сурталчилгаагүй пост'}`);
  }

  let post = null;
  if (!args.offline && API_KEY) {
    try {
      if (kind === 'carousel') {
        const ai = await askGemini(carouselPrompt(fact), (p) => {
          const bad = [];
          if (!p.title) bad.push('title алга');
          if (!Array.isArray(p.groups) || !p.groups.length) bad.push('groups алга');
          if (!p.caption) bad.push('caption алга');
          return bad;
        });
        post = buildCarousel(facts, fact, ai);
      } else {
        const ai = await askGemini(reelPrompt(fact, scene), (p) => {
          const bad = [];
          if (!Array.isArray(p.lines) || p.lines.length < 4) bad.push('lines хэт цөөн');
          if (p.lines?.some((l) => String(l.text ?? '').split(/\s+/).length > 12)) bad.push('мөр хэт урт');
          if (!p.caption) bad.push('caption алга');
          return bad;
        });
        post = buildReel(facts, fact, ai, scene);
      }
    } catch (e) {
      console.log(`\n  ! Gemini бүтсэнгүй: ${String(e.message).slice(0, 200)}`);
      console.log('  i Баримтаас шууд угсарна (offline горим).');
    }
  } else if (!API_KEY) {
    console.log('  i GEMINI_API_KEY алга. Баримтаас шууд угсарна (offline горим).');
  }

  if (!post) post = buildOffline(facts, fact, kind);

  // Урт зураас шүүлтүүр
  post = sanitizeDeep(post);
  post.meta.generatedAt = new Date().toISOString();
  post.meta.source = `https://lfsshanghai.com/${fact.source}`;
  post.meta.slug = (post.meta.slug || 'lfs-post')
    .toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');

  if (hasLongDash(JSON.stringify(post))) {
    console.error('Урт зураас үлдсэн байна (шүүлтүүрийн алдаа).');
    process.exit(1);
  }

  const outPath = path.resolve(ROOT, args.out);
  fs.writeFileSync(outPath, JSON.stringify(post, null, 2) + '\n', 'utf8');
  console.log(`\nБэлэн: ${path.relative(ROOT, outPath)}`);
  console.log(`  kind:  ${post.meta.kind}`);
  console.log(`  slug:  ${post.meta.slug}`);
  if (post.reel) {
    const secs = post.reel.lines.reduce((n, l) => n + l.dur, 0) + 3;
    console.log(`  яриа:  ${post.reel.lines.length} мөр, ${secs.toFixed(1)} секунд, дүр зураг: ${post.reel.scene}`);
  } else {
    console.log(`  slide: ${post.slides.length}`);
  }
  console.log('\nДараа нь: node lfs/verify.js');
}

if (import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error('\nҮүсгэх амжилтгүй:\n' + (e?.message ?? e));
    process.exit(1);
  });
}
