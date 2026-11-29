#!/usr/bin/env node
// ---------------------------------------------------------------------------
// lfs/render.js
// LFS Carousel Engine. post.json уншаад 1080x1350 PNG slide-ууд үүсгэнэ.
// KHAN AI-ийн рендер хөдөлгүүрийг (puppeteer-core + системийн Chrome + autofit +
// noEmDash) дахин ашиглана, зөвхөн дизайн систем нь өөр.
//
//   node lfs/render.js                      # lfs/post.json -> output/<slug>/
//   node lfs/render.js lfs/post.json --keep-html
//   node lfs/render.js --theme night
//
// Багцын слайдыг Gemini бичихгүй: { "type":"lfs_package", "packageId":"full" }
// гэж хэлэхэд үнэ, нэр, багтсан зүйлс бүгд packages.js-ээс бөглөгдөнө.
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

import { renderPost } from '../src/render.js';
import { LFS_TEMPLATES, LFS_TEMPLATE_NAMES } from './templates/index.js';
import { loadFacts, packageSlide } from './facts.js';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export const LFS_DESIGN = {
  name: 'lfs',
  cssPath: path.join(__dirname, 'brand.css'),
  templates: LFS_TEMPLATES,
  templateNames: LFS_TEMPLATE_NAMES,
  themes: { lfs: '', night: 't-night' },
  defaultTheme: 'lfs',
  defaultBrand: 'lfsshanghai.com',
};

export const LOGO = 'assets/img/lfs-logo.png';
const SITE = 'https://lfsshanghai.com';

/** packages.js дээрх PHOTOS-оос зөвшөөрөгдсөн бодит зургийн URL-ууд. */
export function allowedPhotos(data) {
  const out = [];
  for (const [group, list] of Object.entries(data.packages.PHOTOS ?? {})) {
    for (const ph of list) {
      out.push({ group, url: SITE + ph.src, mn: ph.mn });
    }
  }
  return out;
}

/** Cover-ийн bg-г зөвхөн бодит сайтын зурагт хязгаарлана. */
function clampPhotos(post, data) {
  const allow = new Map(allowedPhotos(data).map((p) => [p.url, p]));
  const byName = new Map();
  for (const p of allow.values()) byName.set(p.url.split('/').pop(), p.url);
  const fallback = allowedPhotos(data).find((p) => p.group === 'city')?.url ?? null;

  for (const slide of post.slides ?? []) {
    if (!('bg' in slide)) continue;
    const v = String(slide.bg ?? '');
    if (allow.has(v)) continue;
    // Зөвхөн файлын нэр бичсэн бол түүнийг нь олно
    const guess = byName.get(v.split('/').pop());
    slide.bg = guess ?? fallback;
  }
  return post;
}

/**
 * Слайдуудыг бодит өгөгдлөөр баяжуулна:
 *   - lfs_package  -> packages.js-ээс үнэ, нэр, багтсан зүйлс
 *   - lfs_review   -> reviews.js дээр бодит сэтгэгдэл БАЙХГҮЙ бол слайдыг хаяна
 *   - бүх слайдад лого
 */
export async function hydrate(post) {
  const data = await loadFacts();
  const dropped = [];
  const slides = [];

  for (const slide of post.slides ?? []) {
    if (slide.type === 'lfs_package') {
      const id = slide.packageId ?? slide.id ?? 'full';
      const pkg = data.packages.byId(id);
      if (!pkg) {
        dropped.push(`lfs_package: "${id}" гэсэн багц packages.js дээр байхгүй.`);
        continue;
      }
      slides.push({ ...packageSlide(pkg, data.packages), series: slide.series ?? 'БАГЦ', logo: LOGO });
      continue;
    }

    if (slide.type === 'lfs_review') {
      const real = data.visibleReviews;
      if (!real.length) {
        dropped.push('lfs_review: зөвшөөрөл авсан бодит сэтгэгдэл байхгүй тул слайдыг хаялаа.');
        continue;
      }
      const pick = real[Math.floor(Date.now() / 86_400_000) % real.length];
      const pkg = data.packages.byId(pick.pkg);
      slides.push({
        type: 'lfs_review',
        name: pick.name,
        rating: pick.rating,
        date: pick.date,
        text: pick.text.mn,
        pkgName: pkg?.name?.mn ?? '',
        logo: LOGO,
      });
      continue;
    }

    slides.push({ ...slide, logo: LOGO });
  }

  const out = { ...post, slides };
  clampPhotos(out, data);
  return { post: out, dropped, data };
}

/* ---------------------------------------------------------------- main --- */
function parseArgs(argv) {
  const out = { input: 'lfs/post.json', outDir: null, keepHtml: false, theme: null };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out' || a === '-o') out.outDir = argv[++i];
    else if (a === '--keep-html') out.keepHtml = true;
    else if (a === '--theme') out.theme = argv[++i];
    else rest.push(a);
  }
  if (rest[0]) out.input = rest[0];
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const inputPath = path.isAbsolute(args.input) ? args.input : path.join(ROOT, args.input);
  if (!fs.existsSync(inputPath)) {
    console.error(`post.json олдсонгүй: ${inputPath}\n  node lfs/generate.js ажиллуулж үүсгэнэ.`);
    process.exit(1);
  }

  const raw = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  console.log(`Уншсан: ${path.relative(ROOT, inputPath)}  (${raw.slides?.length ?? 0} slide)`);

  const { post, dropped, data } = await hydrate(raw);
  console.log(`Өгөгдөл: ${data.sources.packages}`);
  data.notes.forEach((n) => console.log('  i ' + n));
  dropped.forEach((d) => console.log('  ! ' + d));

  const t0 = Date.now();
  const { dir, files, warnings, manifest } = await renderPost(post, {
    outDir: args.outDir ? path.resolve(ROOT, args.outDir) : null,
    keepHtml: args.keepHtml,
    theme: args.theme,
    design: LFS_DESIGN,
  });

  // verify.js-д хэрэгтэй нэмэлт мэдээлэл
  manifest.droppedSlides = dropped;
  manifest.dataSources = data.sources;
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  console.log(
    `\nБэлэн: ${files.length} зураг -> ${path.relative(ROOT, dir)}/  (${((Date.now() - t0) / 1000).toFixed(1)}s)`,
  );
  if (warnings.length) {
    console.log('\nСанамж:');
    warnings.forEach((w) => console.log('  ! ' + w));
  }
}

if (import.meta.url === url.pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error('\nРендер амжилтгүй:\n' + (e?.message ?? e));
    process.exit(1);
  });
}
