#!/usr/bin/env node
// ---------------------------------------------------------------------------
// reel/scripts/import-voice.js
// ГАДНААС бичсэн хоолойг (ж: ElevenLabs v3) системд оруулна.
//
// edge-tts инээж чаддаггүй. Инээд, шоолоом, эмоци шаардсан зохиолын хоолойг
// ElevenLabs-ийн вэб дээр бичээд MP3-аар татаж авна. Энэ скрипт тэр MP3-уудын
// ЯГ уртыг хэмжиж, post файлын "dur"-ыг автоматаар тааруулна. Гараар цаг
// тааруулах шаардлагагүй, make-voice.js-тэй яг адилхан.
//
//   1. MP3-уудыг  reel/public/voice/<slug>/  дотор  line-01.mp3, line-02.mp3 ...
//      гэж мөрийн дарааллаар нэрлэж тавина.
//   2. node reel/scripts/import-voice.js --post lfs/post.friends-joke.reel.json
//
// Тугууд:
//   --dir <зам>   MP3 байгаа өөр хавтас (default: reel/public/voice/<slug>)
//   --pad 0.55    мөр хоорондын амьсгаа секундээр
//   --trim        дууны эхэн/адагийн нам гүм хэсгийг хайчилж шинэ MP3 бичнэ
//                 (ElevenLabs ихэвчлэн эхэндээ 0.2-0.5s чимээгүй үлдээдэг)
//
// post файл дээр мөр бүрт "audio" ба шинэ "dur" бичигдэнэ.
// ---------------------------------------------------------------------------

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const REEL = path.resolve(__dirname, '..');
const ROOT = path.resolve(REEL, '..'); // carousel/

function arg(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

/**
 * Энэ компьютер дээр ffmpeg тусад нь суугаагүй байж магадгүй. Гэхдээ Remotion
 * нь өөрийн ffmpeg.exe / ffprobe.exe-г node_modules дотор авч явдаг тул
 * эхлээд тэндээс хайна.
 */
function remotionBins(name) {
  const dir = path.join(REEL, 'node_modules', '@remotion');
  if (!fs.existsSync(dir)) return [];
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  return fs
    .readdirSync(dir)
    .filter((d) => d.startsWith('compositor-'))
    .map((d) => path.join(dir, d, exe))
    .filter((f) => fs.existsSync(f));
}

function findBin(envName, cmd) {
  for (const c of [process.env[envName], cmd, ...remotionBins(cmd)]) {
    if (!c) continue;
    const r = spawnSync(c, ['-version'], { encoding: 'utf8' });
    if (r.status === 0) return c;
  }
  return null;
}

/**
 * ffmpeg огт олдохгүй үеийн нөөц арга: MP3-ийн кадрын толгойг уншиж уртыг
 * ӨӨРӨӨ тооцно. Кадр бүр тогтмол тооны сэмпл агуулдаг тул кадраа тоолоод
 * дээж авалтын давтамжид хуваахад л болно (CBR, VBR хоёулаа ажиллана).
 */
const MP3_BITRATES = {
  // MPEG-1 Layer III
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],
  // MPEG-2 / 2.5 Layer III
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
};
const MP3_RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

function mp3Duration(file) {
  const buf = fs.readFileSync(file);
  let i = 0;

  // ID3v2 толгойг алгасна
  if (buf.length > 10 && buf.toString('ascii', 0, 3) === 'ID3') {
    i = 10 + ((buf[6] & 0x7f) << 21 | (buf[7] & 0x7f) << 14 | (buf[8] & 0x7f) << 7 | (buf[9] & 0x7f));
  }

  let seconds = 0;
  let frames = 0;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) { i++; continue; }

    const verBits = (buf[i + 1] >> 3) & 0x03;   // 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5
    const layer = (buf[i + 1] >> 1) & 0x03;     // 1 = Layer III
    const brIdx = (buf[i + 2] >> 4) & 0x0f;
    const srIdx = (buf[i + 2] >> 2) & 0x03;
    const padding = (buf[i + 2] >> 1) & 0x01;

    if (layer !== 1 || verBits === 1 || brIdx === 0 || brIdx === 15 || srIdx === 3) { i++; continue; }

    const bitrate = (verBits === 3 ? MP3_BITRATES[1] : MP3_BITRATES[2])[brIdx] * 1000;
    const sampleRate = MP3_RATES[verBits][srIdx];
    const samples = verBits === 3 ? 1152 : 576;
    const size = Math.floor((samples / 8) * bitrate / sampleRate) + padding;
    if (!bitrate || !sampleRate || size < 4) { i++; continue; }

    seconds += samples / sampleRate;
    frames++;
    i += size;
  }

  return frames > 4 ? seconds : null;
}

/** Аудио файлын уртыг секундээр хэмжинэ. ffprobe байхгүй бол ffmpeg-ээр. */
function audioDuration(file, { ffprobe, ffmpeg }) {
  if (ffprobe) {
    const r = spawnSync(
      ffprobe,
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
      { encoding: 'utf8' },
    );
    const n = Number(String(r.stdout ?? '').trim());
    if (Number.isFinite(n) && n > 0) return n;
  }
  if (ffmpeg) {
    const r = spawnSync(ffmpeg, ['-hide_banner', '-i', file], { encoding: 'utf8' });
    const m = String(r.stderr ?? '').match(/Duration:\s(\d+):(\d+):(\d+\.?\d*)/);
    if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  // ffmpeg огт байхгүй бол MP3-ийг өөрсдөө уншина.
  if (/\.mp3$/i.test(file)) return mp3Duration(file);
  return null;
}

/** Эхэн/адагийн чимээгүй хэсгийг хайчина. Шинэ файлыг тухайн зам дээр бичнэ. */
function trimSilence(file, { ffmpeg }) {
  if (!ffmpeg) return false;
  const tmp = `${file}.trim.mp3`;
  const r = spawnSync(
    ffmpeg,
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', file,
     '-af',
     'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-45dB:' +
       'detection=peak,areverse,' +
       'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-45dB:' +
       'detection=peak,areverse',
     '-codec:a', 'libmp3lame', '-q:a', '3', tmp],
    { encoding: 'utf8' },
  );
  if (r.status !== 0 || !fs.existsSync(tmp) || fs.statSync(tmp).size === 0) {
    fs.rmSync(tmp, { force: true });
    return false;
  }
  fs.rmSync(file, { force: true });
  fs.renameSync(tmp, file);
  return true;
}

/* ------------------------------------------------------------------ гол -- */
const postRel = arg('--post', 'lfs/post.reel.json');
const postPath = path.resolve(ROOT, postRel);
if (!fs.existsSync(postPath)) throw new Error(`Post файл олдсонгүй: ${postPath}`);

const post = JSON.parse(fs.readFileSync(postPath, 'utf8'));
if (post?.meta?.kind !== 'reel') throw new Error('Энэ post нь reel биш байна.');

const slug = post.meta.slug;
const lines = post.reel.lines ?? [];
if (!lines.length) throw new Error('Ярианы мөр алга.');

const voiceDir = arg('--dir', null)
  ? path.resolve(process.cwd(), arg('--dir'))
  : path.join(REEL, 'public', 'voice', slug);

const pad = Number(arg('--pad', '0.45'));
const doTrim = process.argv.includes('--trim');

const ffmpeg = findBin('FFMPEG_PATH', 'ffmpeg');
const ffprobe = findBin('FFPROBE_PATH', 'ffprobe');
if (!ffmpeg && doTrim) {
  console.warn('САНАМЖ: ffmpeg олдсонгүй тул --trim ажиллахгүй. Уртыг л хэмжинэ.\n');
}

if (!fs.existsSync(voiceDir)) {
  throw new Error(
    [
      `Хоолойн хавтас байхгүй: ${voiceDir}`,
      '',
      'Хийх зүйл: тэр хавтсыг үүсгээд MP3-уудаа дараах нэрээр хийнэ:',
      ...lines.map((l, i) => `  line-${String(i + 1).padStart(2, '0')}.mp3   ${l.who}: ${l.text ?? ''}`),
    ].join('\n'),
  );
}

console.log(`Гаднаас бичсэн хоолойг оруулж байна: ${slug}`);
console.log(`  хавтас:  ${voiceDir}`);
console.log(`  амьсгаа: ${pad}s${doTrim ? '  (чимээгүйг хайчина)' : ''}\n`);

// line-NN.mp3 (эсвэл .wav / .m4a) файлыг олно.
function findFile(i) {
  const base = `line-${String(i + 1).padStart(2, '0')}`;
  for (const ext of ['.mp3', '.wav', '.m4a', '.ogg']) {
    const f = path.join(voiceDir, base + ext);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

const missing = [];
let total = 0;

for (const [i, line] of lines.entries()) {
  const name = `line-${String(i + 1).padStart(2, '0')}`;
  const file = findFile(i);

  if (!file) {
    missing.push(`${name}  ${line.who}: ${line.text ?? ''}`);
    continue;
  }

  if (doTrim) trimSilence(file, { ffmpeg });

  const seconds = audioDuration(file, { ffprobe, ffmpeg });
  if (!seconds) throw new Error(`${name}: дууны уртыг уншиж чадсангүй (${file}).`);

  const dur = Number((seconds + pad).toFixed(2));
  line.dur = dur;
  line.audio = `voice/${slug}/${path.basename(file)}`;
  total += dur;

  const kb = Math.round(fs.statSync(file).size / 1024);
  console.log(
    `  ${name}  ${line.who}  ${seconds.toFixed(2).padStart(5)}s -> dur ${String(dur).padStart(5)}s  ${String(kb).padStart(4)} KB`,
  );
}

if (missing.length) {
  throw new Error(
    [`Дараах мөрийн MP3 олдсонгүй (${voiceDir}):`, ...missing.map((m) => `  ${m}`)].join('\n'),
  );
}

fs.writeFileSync(postPath, `${JSON.stringify(post, null, 2)}\n`, 'utf8');

console.log(`\nЯриа нийт: ${total.toFixed(1)}s (+ outro 3s = ${(total + 3).toFixed(1)}s)`);
if (total + 3 > 30) {
  console.warn('АНХААР: 30 секундээс хэтэрлээ. Мөрийг богиносгох эсвэл --pad 0.25 ашигла.');
}
console.log(`Шинэчлэгдсэн: ${path.relative(ROOT, postPath)}`);
console.log(`Дараа нь: node reel/scripts/render.js --post ${postRel}`);
