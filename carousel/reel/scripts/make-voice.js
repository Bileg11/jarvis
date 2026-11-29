#!/usr/bin/env node
// ---------------------------------------------------------------------------
// reel/scripts/make-voice.js
// Ярианы мөр бүрийг МОНГОЛ хоолойгоор уншуулж, дууны ЯГ уртаар нь post файлын
// dur утгыг автоматаар тааруулна. Гараар цаг тааруулах шаардлагагүй.
//
//   node reel/scripts/make-voice.js --post lfs/post.newyear-wish.reel.json
//   node reel/scripts/make-voice.js --post lfs/post.reel.json --rate +8%
//
// Дүр -> хоолой:  A = Батаа (эр),  B = Есүй (эм)
//   --voice-a mn-MN-BataaNeural   --voice-b mn-MN-YesuiNeural
//
// МӨР ТУС БҮРИЙН ТОХИРГОО (post файлын lines[] дотор):
//   "say"    — уншуулах текст. Дэлгэцэнд "text" гарна, уншихдаа үүнийг
//              ашиглана. Жишээ: text "LFS Shanghai", say "Эл Эф Эс Шанхай".
//   "rate"   — "+14%" хурдан, "-12%" удаан
//   "pitch"  — "+35Hz" өндөр (баярласан), "-30Hz" нам (гунигтай)
//   "volume" — "+10%" чанга
//
// ⚠ edge-tts-д [laughs] гэх мэт ЭМОЦИЙН ШОШГО БАЙХГҮЙ. Microsoft-ийн Edge
// браузерын "чангаар унших" сервис нь зөвхөн хурд/өндөр/чангыг зөвшөөрнө.
// Сэтгэл хөдлөлийг эдгээрийг хослуулж л дуурайлгана.
//
// Гаралт: reel/public/voice/<slug>/line-NN.mp3  (+ .srt уртыг хэмжихэд)
// post файл дээр мөр бүрт "audio" ба шинэ "dur" бичигдэнэ.
//
// ПРОКСИ: edge-tts нь Microsoft-ийн сервер рүү WebSocket-ээр холбогддог.
// Хятадаас шууд холбогдохгүй. Системд VPN/proxy асаалттай байсан ч Python нь
// Windows-ийн proxy тохиргоог ӨӨРӨӨ УНШДАГГҮЙ тул энд олж дамжуулж өгнө.
// ---------------------------------------------------------------------------

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const REEL = path.resolve(__dirname, '..');
const ROOT = path.resolve(REEL, '..'); // carousel/
const REPO = path.resolve(ROOT, '..'); // репогийн үндэс

function arg(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

/** voice/.venv дотор суусан edge-tts-ийг олно. Олдохгүй бол PATH дээрээс. */
function findEdgeTts() {
  if (process.env.EDGE_TTS_PATH) return process.env.EDGE_TTS_PATH;
  const isWin = process.platform === 'win32';
  const local = path.join(
    REPO,
    'voice',
    '.venv',
    isWin ? 'Scripts' : 'bin',
    isWin ? 'edge-tts.exe' : 'edge-tts',
  );
  if (fs.existsSync(local)) return local;
  return isWin ? 'edge-tts.exe' : 'edge-tts';
}

/** Windows-ийн системийн proxy-г бүртгэлээс уншина. */
function windowsSystemProxy() {
  if (process.platform !== 'win32') return null;
  const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
  const enabled = spawnSync('reg', ['query', key, '/v', 'ProxyEnable'], { encoding: 'utf8' });
  if (enabled.status !== 0 || !/ProxyEnable\s+REG_DWORD\s+0x1/i.test(enabled.stdout)) return null;

  const server = spawnSync('reg', ['query', key, '/v', 'ProxyServer'], { encoding: 'utf8' });
  if (server.status !== 0) return null;
  const m = server.stdout.match(/ProxyServer\s+REG_SZ\s+(\S+)/i);
  if (!m) return null;

  const value = m[1];
  // "host:port"  эсвэл  "http=host:port;https=host:port"
  if (value.includes('=')) {
    const pick = value.match(/https=([^;]+)/i) ?? value.match(/http=([^;]+)/i);
    return pick ? `http://${pick[1]}` : null;
  }
  return `http://${value}`;
}

function findProxy() {
  const explicit = arg('--proxy', null);
  if (explicit) return explicit === 'none' ? null : explicit;
  const env =
    process.env.HTTPS_PROXY || process.env.https_proxy ||
    process.env.HTTP_PROXY || process.env.http_proxy;
  if (env) return env;
  return windowsSystemProxy();
}

/** SRT-ийн сүүлийн хугацаанаас дууны уртыг секундээр гаргана. */
function srtDuration(file) {
  if (!fs.existsSync(file)) return null;
  const txt = fs.readFileSync(file, 'utf8');
  const cues = [...txt.matchAll(
    /(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})/g,
  )];
  if (!cues.length) return null;
  const c = cues[cues.length - 1];
  return Number(c[5]) * 3600 + Number(c[6]) * 60 + Number(c[7]) + Number(c[8]) / 1000;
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

const voiceA = arg('--voice-a', 'mn-MN-BataaNeural');
const voiceB = arg('--voice-b', 'mn-MN-YesuiNeural');
// Мөр хоорондын амьсгаа. Хэт бага бол дараагийн мөр дээр давхцсан мэт сонсогдоно.
const pad = Number(arg('--pad', '0.55'));
// Бүх мөрт нийтлэг хэмжүүр. Мөр тус бүр дээр post файлаас дарж бичиж болно.
const rate = arg('--rate', null);
const pitch = arg('--pitch', null);
const volume = arg('--volume', null);

const ttsBin = findEdgeTts();
const proxy = findProxy();

const outDir = path.join(REEL, 'public', 'voice', slug);
fs.mkdirSync(outDir, { recursive: true });

console.log(`Хоолой үүсгэж байна: ${slug}`);
console.log(`  edge-tts: ${ttsBin}`);
console.log(`  proxy:    ${proxy ?? '(хэрэглэхгүй)'}`);
console.log(`  A=${voiceA}  B=${voiceB}  амьсгаа=${pad}s${rate ? `  хурд=${rate}` : ''}\n`);

let total = 0;
for (const [i, line] of lines.entries()) {
  const name = `line-${String(i + 1).padStart(2, '0')}`;
  const mp3 = path.join(outDir, `${name}.mp3`);
  const srt = path.join(outDir, `${name}.srt`);
  const voice = line.who === 'B' ? voiceB : voiceA;

  // Дэлгэцэнд "text" гарна, харин УНШИХ нь "say" (байвал). Ингэснээр
  // "LFS Shanghai" гэж харуулаад "Эл Эф Эс Шанхай" гэж уншуулж болно.
  const spoken = (line.say ?? line.text ?? '').trim();

  // Текстийг ФАЙЛААР дамжуулна. Командын мөрөөр өгвөл Windows дээр кирилл
  // үсэг кодчиллын улмаас гажиж, хоосон файл гарна.
  const tmp = path.join(os.tmpdir(), `lfs-tts-${process.pid}-${i}.txt`);
  fs.writeFileSync(tmp, spoken, 'utf8');

  // Мөр тус бүрийн аяс. Хурд нэмж, өнгийг өндөрсгөвөл баярласан; удаашруулж,
  // намсгавал гунигтай/залхуу сонсогдоно. edge-tts-д эмоцийн шошго байхгүй
  // тул сэтгэл хөдлөлийг ЗӨВХӨН эдгээрээр гаргана.
  const lineRate = line.rate ?? rate;
  const linePitch = line.pitch ?? pitch;
  const lineVolume = line.volume ?? volume;

  const args = [
    '--voice', voice,
    '--file', tmp,
    '--write-media', mp3,
    '--write-subtitles', srt,
  ];
  if (proxy) args.push('--proxy', proxy);
  // "=" хэлбэрээр дамжуулах ёстой. "--pitch", "-30Hz" гэж ТУСАД нь өгвөл
  // Python-ы argparse нь "-30Hz"-ийг тушаалын шошго гэж ойлгоод унана.
  if (lineRate) args.push(`--rate=${lineRate}`);
  if (linePitch) args.push(`--pitch=${linePitch}`);
  if (lineVolume) args.push(`--volume=${lineVolume}`);

  fs.rmSync(mp3, { force: true });
  const r = spawnSync(ttsBin, args, { encoding: 'utf8' });
  fs.rmSync(tmp, { force: true });

  const size = fs.existsSync(mp3) ? fs.statSync(mp3).size : 0;
  if (r.status !== 0 || size === 0) {
    const hint = proxy
      ? 'Proxy ажиллаж байгаа эсэхийг шалга.'
      : 'VPN/proxy асаагаад --proxy http://127.0.0.1:PORT гэж дамжуул.';
    throw new Error(
      `${name}: хоолой үүссэнгүй (${size} байт). ${hint}\n` +
        String(r.stderr ?? '').split('\n').slice(-3).join('\n'),
    );
  }

  const seconds = srtDuration(srt);
  const dur = Number(((seconds ?? 2.5) + pad).toFixed(2));
  line.dur = dur;
  line.audio = `voice/${slug}/${name}.mp3`;
  total += dur;

  const tone = [lineRate, linePitch].filter(Boolean).join(' ');
  console.log(
    `  ${name}  ${line.who}  ${String(seconds?.toFixed(2) ?? '?').padStart(5)}s -> dur ${String(dur).padStart(5)}s  ` +
      `${String(Math.round(size / 1024)).padStart(3)} KB  ${tone}`,
  );
}

fs.writeFileSync(postPath, `${JSON.stringify(post, null, 2)}\n`, 'utf8');

console.log(`\nЯриа нийт: ${total.toFixed(1)}s (+ outro 3s = ${(total + 3).toFixed(1)}s)`);
if (total + 3 > 30) {
  console.warn('АНХААР: 30 секундээс хэтэрлээ. Мөрөө богиносгох эсвэл --rate +10% ашигла.');
}
console.log(`Шинэчлэгдсэн: ${path.relative(ROOT, postPath)}`);
console.log(`Дараа нь: node reel/scripts/render.js --post ${postRel}`);
