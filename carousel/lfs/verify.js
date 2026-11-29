#!/usr/bin/env node
// ---------------------------------------------------------------------------
// lfs/verify.js
// Нийтлэхийн ӨМНӨ бүх зүйлийг шалгана. Алдаа гарвал exit 1 буцаана тул
// GitHub Actions нь буруу контентыг нийтлэхгүйгээр зогсоно.
//
//   node lfs/verify.js                    # lfs/post.json + хамгийн сүүлийн output
//   node lfs/verify.js --slug lfs-prep-sim-reel
//   node lfs/verify.js --post lfs/post.json --strict
//
// Шалгадаг зүйлс:
//   1. Урт зураас (—) хаана ч үлдээгүй эсэх             -> noEmDash()
//   2. Хориотой, баталгаажаагүй үг хэллэг                -> facts.json guards
//   3. Текст дэх БҮХ тоо бодит эх сурвалжид байгаа эсэх  -> packages.js + facts.json
//   4. Текст халилт (render-ийн autofit анхааруулга)
//   5. Зургийн хэмжээ 1080x1350, хоосон/хар биш эсэх
//   6. Видеоны хэмжээ, урт, still frame-үүд (хар дэлгэц, хөдөлгөөнгүй эсэх)
// ---------------------------------------------------------------------------

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

import { hasLongDash } from '../src/text.js';
import { loadFacts, allowedNumbers } from './facts.js';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const errors = [];
const warns = [];
const ok = [];
const fail = (m) => errors.push(m);
const warn = (m) => warns.push(m);
const pass = (m) => ok.push(m);

/* ----------------------------------------------------------- хэрэгслүүд - */
function arg(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

/** Обьект доторх бүх string-ийг зам дагуулан гаргана. */
function* walkStrings(node, trail = '') {
  if (typeof node === 'string') return yield [trail, node];
  if (Array.isArray(node)) {
    for (const [i, v] of node.entries()) yield* walkStrings(v, `${trail}[${i}]`);
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) yield* walkStrings(v, trail ? `${trail}.${k}` : k);
  }
}

/** PNG-ийн IHDR-ээс өргөн, өндрийг уншина. */
function pngSize(file) {
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(24);
  fs.readSync(fd, buf, 0, 24, 0);
  fs.closeSync(fd);
  if (buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function ffmpegPath() {
  for (const cmd of [process.env.FFMPEG_PATH, 'ffmpeg']) {
    if (!cmd) continue;
    const r = spawnSync(cmd, ['-version'], { encoding: 'utf8' });
    if (r.status === 0) return cmd;
  }
  return null;
}

function ffprobePath() {
  for (const cmd of [process.env.FFPROBE_PATH, 'ffprobe']) {
    if (!cmd) continue;
    const r = spawnSync(cmd, ['-version'], { encoding: 'utf8' });
    if (r.status === 0) return cmd;
  }
  return null;
}

/**
 * ffprobe байхгүй үед ffmpeg өөрөө видеоны мэдээллийг stderr дээр хэвлэдэг.
 * Тэндээс хэмжээ, уртыг салгаж авна.
 *   Stream #0:0 ... 1080x1920 ...
 *   Duration: 00:00:29.90, ...
 */
function probeWithFfmpeg(ff, file) {
  const r = spawnSync(ff, ['-hide_banner', '-i', file], { encoding: 'utf8' });
  const text = (r.stderr ?? '') + (r.stdout ?? '');
  const size = text.match(/,\s(\d{2,5})x(\d{2,5})[\s,]/);
  const dur = text.match(/Duration:\s(\d+):(\d+):(\d+\.?\d*)/);
  if (!size && !dur) return null;
  return {
    width: size ? Number(size[1]) : null,
    height: size ? Number(size[2]) : null,
    duration: dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : null,
  };
}

/**
 * Зураг/кадрын дундаж гэрэлтэлт (0-255) ба 8x8 саарал хураангуй.
 * ffmpeg-ээр 8x8 gray болгон шахаж, тэндээс нь тооцно.
 */
function lumaSignature(ff, input, seekSeconds = null) {
  const args = [];
  if (seekSeconds !== null) args.push('-ss', String(seekSeconds));
  args.push('-i', input, '-frames:v', '1', '-vf', 'scale=8:8', '-f', 'rawvideo', '-pix_fmt', 'gray', '-');
  const r = spawnSync(ff, args, { maxBuffer: 1 << 20 });
  if (r.status !== 0 || !r.stdout || r.stdout.length < 64) return null;
  const px = [...r.stdout.subarray(0, 64)];
  const avg = px.reduce((a, b) => a + b, 0) / px.length;
  return { avg, px };
}

function sigDiff(a, b) {
  if (!a || !b) return null;
  let d = 0;
  for (let i = 0; i < 64; i++) d += Math.abs(a.px[i] - b.px[i]);
  return d / 64;
}

/* ------------------------------------------------------ 1-3: текст шалгах */
/** AI бичсэн талбарууд. packages.js-ээс ирсэн текстийг энд шалгахгүй. */
function aiAuthoredText(post) {
  const parts = [];
  const meta = post.meta ?? {};
  parts.push(['meta.caption', meta.caption ?? '']);
  for (const t of meta.hashtags ?? []) parts.push(['meta.hashtags', t]);

  for (const [i, s] of (post.slides ?? []).entries()) {
    if (s.type === 'lfs_package' || s.type === 'lfs_review') continue; // бодит эх сурвалжаас
    for (const [trail, value] of walkStrings(s, `slides[${i}]`)) {
      if (/\.(type|bg|logo|image|avatar|series|cta)$/.test(trail)) continue;
      parts.push([trail, value]);
    }
  }
  if (post.reel) {
    for (const [i, l] of (post.reel.lines ?? []).entries()) parts.push([`reel.lines[${i}]`, l.text ?? '']);
    parts.push(['reel.outro.title', post.reel.outro?.title ?? '']);
  }
  return parts.filter(([, v]) => v && v.trim());
}

function checkText(post, data) {
  // 1) Урт зураас
  let dashes = 0;
  for (const [trail, value] of walkStrings(post)) {
    if (hasLongDash(value)) {
      fail(`Урт зураас үлдсэн: ${trail} -> "${value.slice(0, 70)}"`);
      dashes++;
    }
  }
  if (!dashes) pass('Урт зураас (—) хаана ч алга.');

  const authored = aiAuthoredText(post);

  // 2) Хориотой үг хэллэг
  const banned = data.facts.guards.banned_phrases.map((p) => p.toLowerCase());
  let hits = 0;
  for (const [trail, value] of authored) {
    const low = value.toLowerCase();
    for (const b of banned) {
      if (low.includes(b)) {
        fail(`Баталгаажаагүй/хориотой хэллэг "${b}": ${trail} -> "${value.slice(0, 70)}"`);
        hits++;
      }
    }
  }
  if (!hits) pass(`Хориотой ${banned.length} хэллэгийн аль нь ч алга.`);

  // 3) Тоонууд бодит эх сурвалжид байгаа эсэх
  const allowed = allowedNumbers(data);
  const badNums = [];
  for (const [trail, value] of authored) {
    for (const m of value.matchAll(/\d[\d.,\s]*\d|\d+/g)) {
      const digits = m[0].replace(/[^0-9]/g, '');
      if (digits.length < 2) continue;
      if (allowed.has(digits)) continue;
      // "2026 оны 7 сар" гэх мэт огноо, "X1" гэх визний код зэргийг тооцохгүй
      if (/^(19|20)\d\d$/.test(digits)) continue;
      badNums.push(`${trail}: "${m[0].trim()}"`);
    }
  }
  if (badNums.length) {
    fail(
      'Эх сурвалжид байхгүй тоо олдлоо (AI зохиосон байж магадгүй):\n    ' +
        badNums.slice(0, 8).join('\n    ') +
        (badNums.length > 8 ? `\n    ... нийт ${badNums.length}` : ''),
    );
  } else {
    pass(`Текст дэх бүх тоо packages.js / facts.json дээр байна (${allowed.size} зөвшөөрөгдсөн утга).`);
  }

  // Тайлбарын урт
  const caption = post.meta?.caption ?? '';
  const tags = post.meta?.hashtags ?? [];
  const full = caption + '\n\n' + tags.join(' ');
  if (full.length > 2200) fail(`Instagram тайлбар хэт урт: ${full.length} тэмдэгт (2200 хязгаар).`);
  if (tags.length > 30) fail(`Hashtag хэт олон: ${tags.length} (30 хязгаар).`);
  if (!caption.trim()) fail('meta.caption хоосон байна.');
  if (caption.trim()) pass(`Тайлбар ${full.length} тэмдэгт, ${tags.length} hashtag.`);
}

function checkReelShape(post) {
  const lines = post.reel?.lines ?? [];
  if (lines.length < 4) fail(`Ярианы мөр хэт цөөн: ${lines.length}`);
  if (lines.length > 14) fail(`Ярианы мөр хэт олон: ${lines.length}`);
  const longOnes = lines.filter((l) => String(l.text).split(/\s+/).length > 12);
  if (longOnes.length) fail(`Хадмалд багтахгүй урт мөр ${longOnes.length} байна: "${longOnes[0].text}"`);
  const whos = new Set(lines.map((l) => l.who));
  if (!whos.has('A') || !whos.has('B')) fail('Яриа хоёр дүртэй байх ёстой (A ба B).');
  const secs = lines.reduce((n, l) => n + (Number(l.dur) || 0), 0) + 3;
  if (secs < 15 || secs > 30) fail(`Reel-ийн урт ${secs.toFixed(1)}s. 15-30 секунд байх ёстой.`);
  else pass(`Яриа: ${lines.length} мөр, ${secs.toFixed(1)} секунд, 2 дүр.`);
}

/* ------------------------------------------------------ 4-6: гаралт шалгах */
function latestSlug() {
  const out = path.join(ROOT, 'output');
  if (!fs.existsSync(out)) return null;
  const dirs = fs
    .readdirSync(out, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(out, d.name, 'manifest.json')))
    .map((d) => ({ name: d.name, t: fs.statSync(path.join(out, d.name, 'manifest.json')).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  return dirs[0]?.name ?? null;
}

function checkCarouselFiles(dir, manifest) {
  const before = errors.length;
  const ff = ffmpegPath();
  if (manifest.files.length < 2) fail(`Carousel-д дор хаяж 2 зураг хэрэгтэй, одоо ${manifest.files.length}.`);
  if (manifest.files.length > 10) fail(`Instagram carousel дээд тал нь 10 зураг, одоо ${manifest.files.length}.`);

  for (const f of manifest.files) {
    const file = path.join(dir, f);
    if (!fs.existsSync(file)) {
      fail(`Зураг байхгүй: ${f}`);
      continue;
    }
    const size = pngSize(file);
    if (!size) fail(`${f}: PNG биш байна.`);
    else if (size.width !== 1080 || size.height !== 1350) {
      fail(`${f}: хэмжээ ${size.width}x${size.height}, 1080x1350 байх ёстой.`);
    }
    if (fs.statSync(file).size < 20_000) warn(`${f}: файл хэт жижиг, хоосон байж магадгүй.`);

    if (ff) {
      const sig = lumaSignature(ff, file);
      if (sig && sig.avg < 6) fail(`${f}: зураг бараг бүрэн хар байна (дундаж гэрэл ${sig.avg.toFixed(1)}).`);
    }
  }
  if (errors.length === before) pass(`${manifest.files.length} зураг 1080x1350, бүгд бүтэн.`);
}

function checkVideo(dir, manifest) {
  const file = path.join(dir, manifest.video ?? 'reel.mp4');
  if (!fs.existsSync(file)) return fail(`Видео байхгүй: ${path.relative(ROOT, file)}`);

  const mb = fs.statSync(file).size / 1048576;
  if (mb < 0.3) fail(`Видео хэт жижиг: ${mb.toFixed(2)} MB`);
  if (mb > 300) fail(`Видео хэт том: ${mb.toFixed(0)} MB`);

  const ff = ffmpegPath();
  const probe = ffprobePath();
  let info = null;

  if (probe) {
    const r = spawnSync(
      probe,
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,duration',
       '-show_entries', 'format=duration', '-of', 'json', file],
      { encoding: 'utf8' },
    );
    try {
      const j = JSON.parse(r.stdout);
      const st = j.streams?.[0] ?? {};
      info = {
        width: st.width,
        height: st.height,
        duration: Number(st.duration || j.format?.duration || 0),
      };
    } catch {
      warn('ffprobe-ийн хариуг уншиж чадсангүй.');
    }
  } else if (ff) {
    info = probeWithFfmpeg(ff, file);
  }

  if (!info) {
    warn('ffprobe болон ffmpeg-ээр видеоны урт, нягтыг тодорхойлж чадсангүй.');
  } else {
    if (info.width !== 1080 || info.height !== 1920) {
      fail(`Видеоны хэмжээ ${info.width}x${info.height}, 1080x1920 байх ёстой.`);
    }
    if (info.duration === null) warn('Видеоны уртыг тодорхойлж чадсангүй.');
    else if (info.duration < 15 || info.duration > 30) {
      fail(`Видеоны урт ${info.duration.toFixed(1)}s. 15-30 секунд байх ёстой.`);
    } else {
      pass(`Видео ${info.width}x${info.height}, ${info.duration.toFixed(1)} секунд, ${mb.toFixed(1)} MB.`);
    }
  }

  // Дууны зам байгаа эсэх (хөгжимгүй reel гарахаас сэргийлнэ)
  if (ff) {
    const a = spawnSync(ff, ['-hide_banner', '-i', file], { encoding: 'utf8' });
    const text = (a.stderr ?? '') + (a.stdout ?? '');
    if (/Stream #\d+:\d+.*: Audio:/.test(text)) pass('Видеон дээр дууны зам байна.');
    else fail('Видеон дээр дууны зам АЛГА. Арын хөгжим, эффект нэмэгдээгүй байна.');
  }

  // Still frame-үүд: хар дэлгэц, хөдөлгөөнгүй байдлыг илрүүлнэ
  if (!ff) return warn('ffmpeg олдсонгүй. Still frame шалгалтыг алгаслаа.');

  const seconds = manifest.seconds ?? 20;
  const marks = [0.6, seconds * 0.3, seconds * 0.55, Math.max(0, seconds - 1.4)];
  const stills = path.join(dir, 'stills');
  fs.mkdirSync(stills, { recursive: true });

  const sigs = [];
  for (const [i, at] of marks.entries()) {
    const png = path.join(stills, `${String(i + 1).padStart(2, '0')}-${at.toFixed(1)}s.png`);
    spawnSync(ff, ['-y', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=540:-1', png], {
      stdio: 'ignore',
    });
    const sig = lumaSignature(ff, file, at);
    sigs.push(sig);
    if (!sig) {
      warn(`${at.toFixed(1)}s дээрх кадрыг уншиж чадсангүй.`);
      continue;
    }
    if (sig.avg < 5) fail(`${at.toFixed(1)}s: кадр бүрэн хар байна (гэрэл ${sig.avg.toFixed(1)}).`);
    if (sig.avg > 250) fail(`${at.toFixed(1)}s: кадр бүрэн цагаан байна.`);
  }

  const diffs = [];
  for (let i = 1; i < sigs.length; i++) {
    const d = sigDiff(sigs[i - 1], sigs[i]);
    if (d !== null) diffs.push(d);
  }
  if (diffs.length && Math.max(...diffs) < 2) {
    fail('Кадрууд бие биенээсээ ялгаагүй байна. Видео хөдөлгөөнгүй байж магадгүй.');
  } else if (diffs.length) {
    pass(`Still frame ${sigs.filter(Boolean).length} ширхэг шалгалаа, бүгд гэрэлтэй, хөдөлгөөнтэй.`);
    console.log(`  (кадрууд: ${path.relative(ROOT, stills)}/)`);
  }
}

/* ---------------------------------------------------------------- main --- */
async function main() {
  const strict = process.argv.includes('--strict');
  const postPath = path.resolve(ROOT, arg('--post', 'lfs/post.json'));

  console.log('LFS verify\n' + '='.repeat(56));

  const data = await loadFacts();
  data.notes.forEach((n) => warn(n));

  if (!fs.existsSync(postPath)) {
    fail(`post.json олдсонгүй: ${path.relative(ROOT, postPath)}`);
  } else {
    const post = JSON.parse(fs.readFileSync(postPath, 'utf8'));
    console.log(`Пост:   ${path.relative(ROOT, postPath)}  (${post.meta?.kind ?? '?'})`);
    console.log(`Эх сурвалж: ${data.sources.packages}\n`);
    checkText(post, data);
    if (post.meta?.kind === 'reel') checkReelShape(post);
  }

  const slug = arg('--slug', latestSlug());
  if (!slug) {
    warn('output/ дотор рендерлэсэн пост алга. Зураг, видеоны шалгалтыг алгаслаа.');
  } else {
    const dir = path.join(ROOT, 'output', slug);
    const mf = path.join(dir, 'manifest.json');
    if (!fs.existsSync(mf)) {
      fail(`manifest.json алга: output/${slug}/`);
    } else {
      const manifest = JSON.parse(fs.readFileSync(mf, 'utf8'));
      console.log(`Гаралт: output/${slug}/  (${manifest.kind})`);

      for (const w of manifest.warnings ?? []) {
        if (/хэтэрсэн/.test(w)) fail(`Текст халилт: ${w}`);
        else warn(w);
      }
      for (const d of manifest.droppedSlides ?? []) warn(d);

      if (manifest.kind === 'reel') checkVideo(dir, manifest);
      else checkCarouselFiles(dir, manifest);
    }
  }

  console.log('\n' + '-'.repeat(56));
  ok.forEach((m) => console.log('  OK   ' + m));
  warns.forEach((m) => console.log('  !    ' + m));
  errors.forEach((m) => console.log('  ХАЛТ ' + m));
  console.log('-'.repeat(56));

  if (errors.length) {
    console.log(`\n${errors.length} алдаа. Нийтлэхгүй.`);
    process.exit(1);
  }
  if (strict && warns.length) {
    console.log(`\n--strict горим: ${warns.length} санамжийг алдаа гэж үзлээ.`);
    process.exit(1);
  }
  console.log(`\nБүх шалгалт давлаа${warns.length ? ` (${warns.length} санамжтай)` : ''}. Нийтлэхэд бэлэн.`);
}

main().catch((e) => {
  console.error('\nVerify амжилтгүй:\n' + (e?.message ?? e));
  process.exit(1);
});
