#!/usr/bin/env node
// ---------------------------------------------------------------------------
// reel/scripts/render.js
// lfs/post.json (kind: "reel") -> output/<slug>/reel.mp4  (1080x1920)
//
//   node reel/scripts/render.js
//   node reel/scripts/render.js --post lfs/post.json --concurrency 2
//
// Хүнд ажил учир GitHub Actions (ubuntu-latest) дээр хийхэд тохиромжтой.
// 2015 оны MacBook дээр ажиллана, гэхдээ удаан (--concurrency 1 анхдагч).
// ---------------------------------------------------------------------------

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';

import { findChrome } from '../../src/browser.js';
import { totalFrames, dialogueFrames, OUTRO_SECONDS } from '../src/timeline.js';
import { FPS, WIDTH, HEIGHT } from '../src/config.js';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const REEL = path.resolve(__dirname, '..');
const ROOT = path.resolve(REEL, '..');

function arg(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

function ensureDeps() {
  if (fs.existsSync(path.join(REEL, 'node_modules', 'remotion'))) return;
  throw new Error(
    [
      'Remotion сангууд суугаагүй байна.',
      '',
      '  npm install --prefix reel --no-audit --no-fund',
      '',
      'Эдгээр сан нь зөвхөн 3D reel-д хэрэгтэй. Carousel нь тэдгүйгээр ажиллана.',
    ].join('\n'),
  );
}

/**
 * Remotion-ийн MP4 кодлогч (ffmpeg) нь macOS 15 (Sequoia)-аас дээш шаарддаг.
 * macOS 12 дээр кадр нь зурагдана, гэхдээ MP4 болгож хураах үед унана.
 * Тиймээс хуучин Mac дээр --still горимоор урьдчилан харж, бүтэн MP4-ийг
 * GitHub Actions (ubuntu) дээр рендерлэнэ.
 */
function macOsTooOld() {
  if (process.platform !== 'darwin') return false;
  const major = Number(String(os.release()).split('.')[0]);
  return Number.isFinite(major) && major < 24; // Darwin 24 = macOS 15
}

function ensureAudio() {
  const dir = path.join(REEL, 'public', 'audio');
  const need = ['bed.wav', 'bed-festive.wav', 'bed-jingle.wav', 'pop.wav', 'whoosh.wav'];
  if (need.every((f) => fs.existsSync(path.join(dir, f)))) return;
  console.log('Дууны файл үүсгэж байна...');
  const r = spawnSync(process.execPath, [path.join(REEL, 'scripts', 'make-audio.js')], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('Дуу үүсгэж чадсангүй.');
}

/* ------------------------------------------------- системийн ffmpeg ----- */
function systemFfmpeg() {
  for (const cmd of [process.env.FFMPEG_PATH, 'ffmpeg']) {
    if (!cmd) continue;
    const r = spawnSync(cmd, ['-version'], { encoding: 'utf8' });
    if (r.status === 0) return cmd;
  }
  return null;
}

/**
 * Дууг КОДООР холино: арын хөгжим + мөр бүрийн "поп" + outro-гийн "вүүш".
 * Remotion-ийн дотоод ffmpeg хуучин macOS дээр аудио уншиж чаддаггүй тул
 * энэ ажлыг системийн ffmpeg хийнэ. Хугацаа нь Dialogue.jsx-тэй яг таарна.
 */
function buildAudio(ff, { lines, frames, fps, outFile, music }) {
  const dir = path.join(REEL, 'public', 'audio');
  const bed = path.join(dir, path.basename(music ?? 'audio/bed.wav'));
  const pop = path.join(dir, 'pop.wav');
  const whoosh = path.join(dir, 'whoosh.wav');
  const duration = frames / fps;

  // Мөр бүрийн эхлэх хором (src/timeline.js-ийн buildTimeline-тай ижил тооцоо)
  const starts = [];
  let f = 0;
  for (const l of lines) {
    starts.push(f / fps);
    f += Math.max(1, Math.round((Number(l.dur) || 2.5) * fps));
  }
  const whooshAt = Math.max(0, (f - 4) / fps);

  const inputs = ['-i', bed];
  const parts = ['[0:a]volume=0.55[b]'];
  const labels = ['[b]'];

  starts.forEach((t, i) => {
    inputs.push('-i', pop);
    parts.push(`[${i + 1}:a]adelay=${Math.round(t * 1000)}:all=1,volume=0.5[p${i}]`);
    labels.push(`[p${i}]`);
  });

  inputs.push('-i', whoosh);
  parts.push(`[${starts.length + 1}:a]adelay=${Math.round(whooshAt * 1000)}:all=1,volume=0.6[w]`);
  labels.push('[w]');

  parts.push(
    `${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=longest[m]`,
    `[m]atrim=0:${duration.toFixed(3)},asetpts=N/SR/TB[a]`,
  );

  const r = spawnSync(
    ff,
    ['-y', '-hide_banner', '-loglevel', 'error', ...inputs,
     '-filter_complex', parts.join(';'), '-map', '[a]', '-ar', '44100', '-ac', '1', outFile],
    { stdio: 'inherit' },
  );
  if (r.status !== 0 || !fs.existsSync(outFile)) throw new Error('Дууны замыг бэлдэж чадсангүй.');
  return outFile;
}

/** element-000.png гэх мэт нэрнээс тэгийн урттай загварыг таана. */
function framePattern(dir) {
  const files = fs.readdirSync(dir).filter((f) => /^element-\d+\.png$/.test(f));
  if (!files.length) throw new Error(`Кадрын PNG олдсонгүй: ${dir}`);
  const width = files[0].replace(/^element-|\.png$/g, '').length;
  return { pattern: path.join(dir, `element-%0${width}d.png`), count: files.length };
}

function main() {
  const postPath = path.resolve(ROOT, arg('--post', 'lfs/post.json'));
  if (!fs.existsSync(postPath)) throw new Error(`post.json олдсонгүй: ${postPath}`);

  const post = JSON.parse(fs.readFileSync(postPath, 'utf8'));
  if (post.meta?.kind !== 'reel' || !post.reel) {
    const sample = path.join(ROOT, 'lfs', 'post.reel.json');
    throw new Error(
      [
        `${path.relative(ROOT, postPath)} нь reel биш байна (kind: ${post.meta?.kind ?? '?'}).`,
        '',
        'Шийдэл:',
        '  node lfs/generate.js --kind reel        # шинэ reel үүсгэнэ',
        ...(fs.existsSync(sample)
          ? ['  node reel/scripts/render.js --post lfs/post.reel.json --still   # бэлэн жишээг харна']
          : []),
      ].join('\n'),
    );
  }

  // Горимын тугууд (props бичихээс ӨМНӨ тодорхойлно)
  const still = process.argv.includes('--still');
  // PNG дараалал + системийн ffmpeg. Хуучин macOS дээр автоматаар сонгогдоно.
  const pngSeq = process.argv.includes('--png-seq') || (!still && macOsTooOld());
  const keepFrames = process.argv.includes('--keep-frames');
  // Кадрууд аль хэдийн зурагдсан бол дахин зурахгүй, шууд видео болгоно.
  const fromFrames = process.argv.includes('--from-frames');
  const scale = arg('--scale', '') || '';
  const stillFrame = arg('--still', '') && /^\d+$/.test(arg('--still', '')) ? Number(arg('--still')) : null;

  ensureDeps();
  ensureAudio();

  let { scene, hud, lines, outro, music, musicVolume, musicOutroBoost } = post.reel;

  // Арын хөгжим байхгүй бол дуугүй видео гаргахын оронд энд зогсоно.
  // Зохиогчийн эрхтэй дуу нь git-д ордоггүй (carousel/.gitignore) тул
  // энэ репог өөр компьютер дээр сэргээхэд тэр файл байхгүй байж болно.
  if (music) {
    const musicFile = path.join(REEL, 'public', music);
    if (!fs.existsSync(musicFile)) {
      console.warn(
        `\nАНХААР: "${music}" олдсонгүй.\n` +
          '  Энэ нь git-д ордоггүй дуу байж магадгүй (зохиогчийн эрхтэй файлуудыг\n' +
          '  санаатайгаар оруулдаггүй). Оронд нь audio/bed-jingle.wav хэрэглэнэ.\n' +
          `  Өөрийн дууг ${path.relative(ROOT, path.dirname(musicFile))}/ дотор тавь.\n`,
      );
      music = 'audio/bed-jingle.wav';
    }
  }

  const frames = totalFrames(lines, FPS);
  const seconds = frames / FPS;
  if (seconds < 10 || seconds > 32) {
    throw new Error(`Видеоны урт ${seconds.toFixed(1)}s. 15-30 секундэд багтах ёстой.`);
  }

  const slug = post.meta.slug ?? 'lfs-reel';
  const outDir = path.join(ROOT, 'output', slug);
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'reel.mp4');

  const propsFile = path.join(os.tmpdir(), `lfs-reel-props-${process.pid}.json`);
  fs.writeFileSync(
    propsFile,
    JSON.stringify({
      scene, hud, lines, outro,
      ...(music ? { music } : {}),
      ...(musicVolume ? { musicVolume } : {}),
      ...(musicOutroBoost ? { musicOutroBoost } : {}),
      brand: post.meta.brand ?? 'lfsshanghai.com',
      // PNG дараалал зурах үед Remotion дуу уншихгүй. Дууг дараа нь холино.
      muted: pngSeq,
    }),
  );

  // Three.js-д GPU backend хэрэгтэй. CI (Linux) дээр swangle, macOS дээр angle.
  // Three.js-д GPU backend: macOS болон Windows дээр angle, Linux CI дээр swangle.
  const defaultGl = process.platform === 'linux' ? 'swangle' : 'angle';
  const gl = arg('--gl', process.env.REMOTION_GL || defaultGl);
  const concurrency = arg('--concurrency', process.env.REMOTION_CONCURRENCY || '1');

  // npx-ийн оронд локал binary-г шууд дуудна (найдвартай, хурдан).
  // Windows дээр нэр нь remotion.cmd бөгөөд .cmd файлыг ажиллуулахад shell хэрэгтэй.
  const isWin = process.platform === 'win32';
  const localBin = path.join(REEL, 'node_modules', '.bin', isWin ? 'remotion.cmd' : 'remotion');
  const useLocal = fs.existsSync(localBin);
  const cmd = useLocal ? localBin : isWin ? 'npx.cmd' : 'npx';
  // --still: ганц кадрыг PNG болгож урьдчилан харна (хуучин Mac дээр ч ажиллана)
  const stillAt = stillFrame ?? Math.round(frames * 0.35);
  const stillFile = path.join(outDir, `preview-${stillAt}.png`);

  const framesDir = path.join(outDir, 'frames');
  const common = [
    `--props=${propsFile}`,
    `--gl=${gl}`,
    ...(scale ? [`--scale=${scale}`] : []),
    '--log=info',
  ];

  let args;
  if (still) {
    args = [
      ...(useLocal ? [] : ['remotion']),
      'still', 'src/index.jsx', 'LfsDialogue', stillFile,
      `--frame=${stillAt}`,
      ...common,
    ];
  } else if (pngSeq) {
    if (!fromFrames) {
      fs.rmSync(framesDir, { recursive: true, force: true });
      fs.mkdirSync(framesDir, { recursive: true });
    }
    args = [
      ...(useLocal ? [] : ['remotion']),
      'render', 'src/index.jsx', 'LfsDialogue', framesDir,
      '--sequence',
      `--frames=0-${frames - 1}`,
      `--concurrency=${concurrency}`,
      ...common,
    ];
  } else {
    args = [
      ...(useLocal ? [] : ['remotion']),
      'render', 'src/index.jsx', 'LfsDialogue', outFile,
      `--frames=0-${frames - 1}`,
      `--concurrency=${concurrency}`,
      '--codec=h264',
      '--crf=20',
      ...common,
    ];
  }

  if (pngSeq && macOsTooOld()) {
    console.log(
      [
        '',
        'Энэ Mac нь macOS 15-аас хуучин тул Remotion өөрөө MP4 хийж чадахгүй.',
        'Иймд кадрыг PNG болгон зураад, системийн ffmpeg-ээр видео болгоно.',
        'Үр дүн нь ижил, зөвхөн илүү удаан.',
        '',
      ].join('\n'),
    );
  }
  // Системд суусан Chrome-ыг ашиглана. Эс бөгөөс Remotion өөрөө 150MB орчим
  // headless shell татдаг (0₮, хөнгөн байх зарчимд нийцэхгүй).
  let browser = process.env.REMOTION_BROWSER;
  if (!browser) {
    try {
      browser = findChrome();
    } catch {
      console.warn('САНАМЖ: системийн Chrome олдсонгүй. Remotion өөрөө браузер татаж магадгүй.');
    }
  }
  if (browser) args.push(`--browser-executable=${browser}`);

  console.log(`Reel: ${slug}`);
  console.log(`  дүр зураг: ${scene}  |  ${lines.length} мөр  |  ${seconds.toFixed(1)}s (outro ${OUTRO_SECONDS}s)`);
  console.log(`  ${WIDTH}x${HEIGHT} @ ${FPS}fps  |  gl=${gl}  concurrency=${concurrency}`);
  console.log(
    `  горим: ${still ? 'still (урьдчилан харах PNG)' : pngSeq ? 'PNG дараалал + системийн ffmpeg' : 'Remotion render (MP4)'}`,
  );
  console.log(`  ${useLocal ? 'remotion' : 'npx remotion'} ${args.slice(useLocal ? 0 : 1).join(' ')}\n`);

  const skipRender = pngSeq && fromFrames && fs.existsSync(framesDir);
  if (skipRender) console.log('  --from-frames: кадрыг дахин зурахгүй, шууд видео болгоно.\n');

  // Windows дээр shell: true тул аргументууд нэг командын мөр болж нийлдэг.
  // Зай (space) агуулсан зам (ж: "C:\Program Files\...\chrome.exe") хашилтгүй
  // бол тасарна. Тиймээс зайтай аргументыг хашилтална.
  const quoteWin = (a) => {
    if (!/\s/.test(a) || a.includes('"')) return a;
    const eq = a.startsWith('--') ? a.indexOf('=') : -1;
    return eq > 0 ? `${a.slice(0, eq + 1)}"${a.slice(eq + 1)}"` : `"${a}"`;
  };
  const spawnCmd = isWin ? quoteWin(cmd) : cmd;
  const spawnArgs = isWin ? args.map(quoteWin) : args;

  const r = skipRender
    ? { status: 0 }
    : spawnSync(spawnCmd, spawnArgs, {
        cwd: REEL,
        stdio: 'inherit',
        env: process.env,
        // Windows дээр .cmd файлыг ажиллуулахад shell заавал хэрэгтэй (Node 20+)
        shell: isWin,
      });
  fs.rmSync(propsFile, { force: true });

  if (still) {
    if (r.status !== 0 || !fs.existsSync(stillFile)) throw new Error('Урьдчилан харах кадр гарсангүй.');
    console.log(`\nУрьдчилан харах: ${path.relative(ROOT, stillFile)}  (кадр ${stillAt})`);
    return;
  }

  if (r.status !== 0) {
    throw new Error(
      `Remotion ${pngSeq ? 'кадр зурж' : 'render'} чадсангүй (код ${r.status}).` +
        (!pngSeq && macOsTooOld()
          ? '\n--png-seq горимыг ашигла, эсвэл GitHub Actions дээр рендерлэ.'
          : ''),
    );
  }

  // ---- PNG дараалал -> MP4 (дуутай) ----
  if (pngSeq) {
    const ff = systemFfmpeg();
    if (!ff) {
      throw new Error(
        `Кадрууд бэлэн (${path.relative(ROOT, framesDir)}) ч ffmpeg олдсонгүй.\n` +
          'FFMPEG_PATH-ээр замыг нь заа, эсвэл ffmpeg суулга.',
      );
    }

    const { pattern, count } = framePattern(framesDir);
    console.log(`\nКадр: ${count} ширхэг. Дуу холиод видео болгож байна...`);

    const audioFile = path.join(outDir, 'audio.wav');
    buildAudio(ff, { lines, frames, fps: FPS, outFile: audioFile, music });

    const enc = spawnSync(
      ff,
      ['-y', '-hide_banner', '-loglevel', 'error', '-stats',
       '-framerate', String(FPS), '-start_number', '0', '-i', pattern,
       '-i', audioFile,
       '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
       '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.0',
       '-c:a', 'aac', '-b:a', '128k',
       '-movflags', '+faststart', '-shortest', outFile],
      { stdio: 'inherit' },
    );
    if (enc.status !== 0 || !fs.existsSync(outFile)) throw new Error('ffmpeg видео хийж чадсангүй.');

    fs.rmSync(audioFile, { force: true });
    if (!keepFrames) fs.rmSync(framesDir, { recursive: true, force: true });
    else console.log(`  кадруудыг үлдээлээ: ${path.relative(ROOT, framesDir)}/`);
  }

  if (!fs.existsSync(outFile)) throw new Error('MP4 үүсээгүй байна.');

  const manifest = {
    slug,
    kind: 'reel',
    design: 'lfs',
    createdAt: new Date().toISOString(),
    width: WIDTH,
    height: HEIGHT,
    fps: FPS,
    frames,
    seconds: Math.round(seconds * 100) / 100,
    scene,
    lineCount: lines.length,
    encoder: pngSeq ? 'png-sequence + system ffmpeg' : 'remotion',
    caption: post.meta.caption ?? '',
    hashtags: post.meta.hashtags ?? [],
    files: ['reel.mp4'],
    video: 'reel.mp4',
    warnings: [],
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  const mb = (fs.statSync(outFile).size / 1048576).toFixed(1);
  console.log(`\nБэлэн: ${path.relative(ROOT, outFile)}  ${mb} MB  ${seconds.toFixed(1)}s`);
  console.log(`Дараа нь: node lfs/verify.js`);
}

try {
  main();
} catch (e) {
  console.error('\nReel рендер амжилтгүй:\n' + (e?.message ?? e));
  process.exit(1);
}
