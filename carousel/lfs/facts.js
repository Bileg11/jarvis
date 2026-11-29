// ---------------------------------------------------------------------------
// facts.js
// LFS-ийн БОДИТ өгөгдлийг нэг цонхоор нийлүүлнэ.
//
//   1) js/packages.js  -> багц, үнэ, хөтөлбөр, шинжилгээний тоо (single source of truth)
//   2) js/reviews.js   -> зөвшөөрөл авсан бодит сэтгэгдэл (хоосон байж болно)
//   3) lfs/data/facts.json -> сайтын блог хуудсуудаас гаргасан зөвлөгөөний баримтууд
//
// ХЭЗЭЭ Ч үнэ, нөхцөлийг энэ файл дотор бичихгүй. Зөвхөн уншина.
//
// packages.js-ийг хаанаас уншихаа дараах дарааллаар шийднэ:
//   a) LFS_PACKAGES_PATH / LFS_SITE_DIR  (хэрэглэгч заасан)
//   b) Локал машин дээрх мэдэгдэж байгаа хавтсууд
//   c) https://lfsshanghai.com/js/packages.js  (CI дээр ингэж уншина)
//   d) lfs/.cache/ дотор хадгалсан хуулбар (сүүлчийн арга, хэр хуучин болохыг хэлнэ)
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import vm from 'node:vm';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CACHE = path.join(__dirname, '.cache');

const SITE = 'https://lfsshanghai.com';

/** Сайтын хавтас локал машин дээр байж болох замууд. */
function siteDirCandidates() {
  return [
    process.env.LFS_SITE_DIR,
    path.join(os.homedir(), 'Desktop', 'bileg11.github.io'),
    path.join(os.homedir(), 'bileg11.github.io'),
    path.join(os.homedir(), 'lfsshanghai.com'),
  ].filter(Boolean);
}

/**
 * packages.js / reviews.js нь UMD хэлбэртэй, module.exports-оор өгөгдөл буцаадаг.
 * Түүнийг дотоод vm дотор ямар ч I/O эрхгүйгээр ажиллуулж, зөвхөн өгөгдлийг авна.
 * (require, process, fs зэрэг sandbox дотор ОГТ байхгүй тул файл уншиж, сүлжээнд
 * гарч чадахгүй. Алсаас татсан файлыг ч аюулгүй уншина.)
 */
function evalUmd(code, label) {
  const sandbox = { module: { exports: {} }, self: {}, globalThis: undefined };
  sandbox.exports = sandbox.module.exports;
  try {
    vm.runInNewContext(code, sandbox, { timeout: 5000, filename: label });
  } catch (e) {
    throw new Error(`${label} ажиллуулж чадсангүй: ${e.message}`);
  }
  const data = sandbox.module.exports;
  if (!data || typeof data !== 'object') throw new Error(`${label}: өгөгдөл буцаагүй.`);
  return data;
}

async function fetchText(href) {
  const res = await fetch(href, { headers: { 'User-Agent': 'lfs-content-bot' } });
  if (!res.ok) throw new Error(`${href} -> HTTP ${res.status}`);
  return res.text();
}

/** Нэг файлыг локал -> сүлжээ -> cache дарааллаар уншина. */
async function loadSource(file, { required = true } = {}) {
  // a) Хэрэглэгч заасан тодорхой зам
  const direct = file === 'packages.js' ? process.env.LFS_PACKAGES_PATH : process.env.LFS_REVIEWS_PATH;
  if (direct && fs.existsSync(direct)) {
    return { code: fs.readFileSync(direct, 'utf8'), from: direct, origin: 'local' };
  }

  // b) Мэдэгдэж байгаа локал хавтсууд
  for (const dir of siteDirCandidates()) {
    const p = path.join(dir, 'js', file);
    if (fs.existsSync(p)) {
      return { code: fs.readFileSync(p, 'utf8'), from: p, origin: 'local' };
    }
  }

  // c) Шууд сайтаас (CI дээрх үндсэн арга)
  const href = `${SITE}/js/${file}`;
  try {
    const code = await fetchText(href);
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(path.join(CACHE, file), code, 'utf8');
    return { code, from: href, origin: 'site' };
  } catch (e) {
    // d) Хадгалсан хуулбар
    const cached = path.join(CACHE, file);
    if (fs.existsSync(cached)) {
      const ageDays = (Date.now() - fs.statSync(cached).mtimeMs) / 86_400_000;
      return {
        code: fs.readFileSync(cached, 'utf8'),
        from: cached,
        origin: 'cache',
        ageDays: Math.round(ageDays * 10) / 10,
      };
    }
    if (!required) return null;
    throw new Error(
      [
        `${file}-ийг уншиж чадсангүй: ${e.message}`,
        '',
        'Шийдэл:',
        `  1) LFS сайтын хавтсыг заа: export LFS_SITE_DIR=~/Desktop/bileg11.github.io`,
        `  2) Эсвэл сүлжээнд холбогдоод ${href} уншигдахыг шалга.`,
        '',
        'ЧУХАЛ: үнэ, багцын мэдээллийг гараар бичиж НӨХӨЖ БОЛОХГҮЙ.',
      ].join('\n'),
    );
  }
}

/* ------------------------------------------------------------- facts.json */
export function loadLocalFacts() {
  const p = path.join(__dirname, 'data', 'facts.json');
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

/* ------------------------------------------------------------------ main - */
let cached = null;

/**
 * Бүх бодит өгөгдлийг нэг объект болгож буцаана.
 * @returns {Promise<{packages, reviews, facts, sources, notes}>}
 */
export async function loadFacts() {
  if (cached) return cached;

  const notes = [];
  const pkgSrc = await loadSource('packages.js');
  const packages = evalUmd(pkgSrc.code, 'packages.js');
  if (!Array.isArray(packages.PACKAGES) || !packages.PACKAGES.length) {
    throw new Error('packages.js дотор PACKAGES хоосон байна.');
  }
  if (pkgSrc.origin === 'cache') {
    notes.push(`packages.js-ийг cache-ээс уншлаа (${pkgSrc.ageDays} хоногийн хуучин). Үнэ хуучирсан байж магадгүй.`);
  }

  let reviews = { REVIEWS: [], visible: () => [], forPackage: () => [], aggregate: () => null };
  const revSrc = await loadSource('reviews.js', { required: false });
  if (revSrc) {
    try {
      reviews = evalUmd(revSrc.code, 'reviews.js');
    } catch (e) {
      notes.push(`reviews.js уншигдсангүй: ${e.message}. Сэтгэгдлийн слайд гарахгүй.`);
    }
  }

  const visible = typeof reviews.visible === 'function' ? reviews.visible() : [];
  if (!visible.length) {
    notes.push('reviews.js дотор зөвшөөрөл авсан бодит сэтгэгдэл БАЙХГҮЙ. Сэтгэгдлийн слайд алгасагдана.');
  }

  // Үнэ хүчинтэй хугацаа дууссан эсэх
  if (packages.PRICE_VALID_UNTIL && new Date(packages.PRICE_VALID_UNTIL) < new Date()) {
    notes.push(`packages.js дээрх PRICE_VALID_UNTIL (${packages.PRICE_VALID_UNTIL}) хугацаа дууссан. Үнийг шинэчлэх хэрэгтэй.`);
  }

  cached = {
    packages,
    reviews,
    visibleReviews: visible,
    facts: loadLocalFacts(),
    sources: { packages: pkgSrc.from, reviews: revSrc?.from ?? null },
    notes,
  };
  return cached;
}

/* ------------------------------------------------------------- хэрэгслүүд */
/** "₮4,800,000" */
export function priceMnt(pkg) {
  return '₮' + Number(pkg.price.mnt).toLocaleString('en-US');
}

/** Сонгосон багцыг slide-д тохирох хэлбэрт хөрвүүлнэ (текст нь packages.js-ээс). */
export function packageSlide(pkg, packagesApi) {
  return {
    type: 'lfs_package',
    name: pkg.name.mn,
    badge: pkg.badge?.mn ?? '',
    price: priceMnt(pkg),
    per: 'хүн',
    duration: pkg.duration.mn,
    keys: (pkg.key ?? []).map((k) => stripTags(k.mn)),
    allIn: pkg.allIn?.mn ?? null,
    notIncluded: pkg.notIncluded?.mn ?? null,
    testCount: pkg.hasTests && packagesApi?.testCount ? packagesApi.testCount() : null,
  };
}

/** packages.js-д <strong> тэг бий. Зураг дээр хэрэггүй тул цэвэрлэнэ. */
export function stripTags(s = '') {
  return String(s).replace(/<[^>]+>/g, '').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Текстэд зөвшөөрөгдөх тоонуудын олонлог.
 * verify.js нь контент дотор гарч ирсэн бүх тоог ЗӨВХӨН эндээс хайна.
 * Ингэснээр AI шинэ үнэ, шинэ хувь зохиож чадахгүй.
 */
export function allowedNumbers(data) {
  const set = new Set();
  const add = (v) => {
    if (v === null || v === undefined) return;
    const digits = String(v).replace(/[^0-9]/g, '');
    if (digits.length >= 2) set.add(digits);
  };

  for (const p of data.packages.PACKAGES) {
    add(p.price?.mnt);
    add(p.price?.usd);
    add(p.price?.cny);
    add(p.days);
    add(p.nights);
    add(p.hotel?.stars);
  }
  if (data.packages.testCount) add(data.packages.testCount());
  add(data.packages.PRICE_VALID_UNTIL?.slice(0, 4));

  // facts.json дотор бичигдсэн бүх тоо (сайтаас авсан тул бодит)
  const walk = (node) => {
    if (typeof node === 'string') {
      for (const m of node.matchAll(/[0-9][0-9,.\s]*/g)) add(m[0]);
      return;
    }
    if (typeof node === 'number') return add(node);
    if (Array.isArray(node)) return node.forEach(walk);
    if (node && typeof node === 'object') return Object.values(node).forEach(walk);
  };
  walk(data.facts);

  // Сэтгэгдлийн од, огноо
  for (const r of data.visibleReviews) {
    add(r.rating);
    add(r.date?.slice(0, 4));
  }

  // Ердийн он, хуваарийн тоо
  ['2026', '2027', '24', '30'].forEach(add);
  return set;
}
