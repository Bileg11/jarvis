#!/usr/bin/env node
// ---------------------------------------------------------------------------
// make-audio.js
// Арын хөгжим ба дууны эффектийг КОДООР үүсгэнэ. Татаж авах зүйлгүй, лицензийн
// асуудалгүй, 0 төгрөг. Монгол TTS ОГТ ашиглахгүй: зөвхөн хөгжим + эффект.
//
//   node reel/scripts/make-audio.js
//     -> reel/public/audio/bed.wav     (35 сек зөөлөн арын хөгжим)
//     -> reel/public/audio/pop.wav     (хадмал гарах үеийн "поп")
//     -> reel/public/audio/whoosh.wav  (шилжилтийн "вүүш")
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '..', 'public', 'audio');

const RATE = 44100;

/** Float массивыг 16 bit mono WAV болгож бичнэ. */
function writeWav(file, samples) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(RATE, 24);
  buf.writeUInt32LE(RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(file, buf);
  return buf.length;
}

const note = (semitonesFromA4) => 440 * Math.pow(2, semitonesFromA4 / 12);

/**
 * Арын хөгжим: удаан аялгуутай, зөөлөн 4 аккорд эргэлдэнэ.
 * Яриа, хадмал дээр гацахгүйн тулд дууг нам (0.16) байлгана.
 */
function makeBed(seconds = 35) {
  const n = seconds * RATE;
  const out = new Float32Array(n);

  // Am  F  C  G  (нэг аккорд 2 секунд)
  const chords = [
    [-12, -9, -5], // A3 C4 E4
    [-16, -9, -4], // F3 A3 F4-ish
    [-21, -17, -12], // C3 E3 A3
    [-14, -10, -7], // G3 B3 D4
  ];
  const chordLen = 2 * RATE;

  // Аялгууны хөдөлгөөн (пентатоник)
  const melody = [0, 3, 7, 10, 7, 3];
  const noteLen = Math.round(0.5 * RATE);

  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const ci = Math.floor(i / chordLen) % chords.length;
    const inChord = (i % chordLen) / chordLen;
    // Аккорд бүрийн эхэнд зөөлөн орж, төгсгөлд нь намжина
    const swell = Math.sin(Math.PI * inChord) * 0.75 + 0.25;

    let pad = 0;
    for (const st of chords[ci]) {
      const f = note(st);
      pad += Math.sin(2 * Math.PI * f * t) * 0.33;
      pad += Math.sin(2 * Math.PI * f * 2 * t) * 0.08; // октав өнгө
    }

    const mi = Math.floor(i / noteLen) % melody.length;
    const inNote = (i % noteLen) / noteLen;
    const env = Math.exp(-3.2 * inNote);
    const mf = note(melody[mi]);
    const lead = Math.sin(2 * Math.PI * mf * t) * env * 0.22;

    // Эхний ба сүүлийн 1.5 секундын fade
    const fade = Math.min(1, t / 1.5, (seconds - t) / 1.5);
    out[i] = (pad * 0.22 * swell + lead) * 0.22 * Math.max(0, fade);
  }
  return out;
}

/**
 * ШИНЭ ЖИЛИЙН арын хөгжим. bed.wav-аас ялгаатай нь:
 *   - чаргын хонх (sleigh bells): өндөр давтамжийн шуугианыг хэмнэлтэй цохино
 *   - хонхон аялгуу (glockenspiel): до мажор, баяр хөөртэй
 *   - дулаан аккордын дэвсгэр
 * Бүгд кодоор үүснэ тул лицензийн асуудал ОГТ байхгүй, Instagram дуугүй
 * болгохгүй. Монгол яриан дээр гацахгүйн тулд дууг нам байлгана.
 */
function makeFestiveBed(seconds = 35) {
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(n);

  const BPM = 100;
  const beat = 60 / BPM;          // 0.6 сек
  const eighth = beat / 2;        // чаргын хонхны хэмнэл
  const bar = beat * 4;           // 2.4 сек, нэг аккорд

  // До мажор: C - Am - F - G. Мажор тул баяртай сонсогдоно.
  const chords = [
    [-21, -17, -14], // C3  E3  G3
    [-24, -21, -17], // A2  C3  E3
    [-28, -24, -21], // F2  A2  C3
    [-26, -22, -19], // G2  B2  D3
  ];

  // Хонхон аялгуу: [хагас тонны зөрүү A4-ээс, урт долоонхоор]
  // До мажорын зэрэгцээ: C5=3 D5=5 E5=7 G5=10 A5=12 C6=15
  const melody = [
    [7, 2], [7, 2], [10, 4],          // ми ми соль
    [3, 2], [5, 2], [7, 4],           // до рэ ми
    [10, 2], [12, 2], [10, 2], [7, 2], // соль ля соль ми
    [5, 4], [3, 4],                    // рэ до
  ];

  // Аялгууны эхлэх хором бүрийг урьдчилж тооцно
  const hits = [];
  let cursor = 0;
  for (const [semi, eighths] of melody) {
    hits.push({ start: cursor, dur: eighths * eighth, semi });
    cursor += eighths * eighth;
  }
  const phrase = cursor; // нэг эргэлтийн урт

  /** Хонхны өнгө: үндсэн ая дээр дээд хэсгүүд нэмж, хурдан унтарна. */
  function bell(freq, age) {
    const env = Math.exp(-3.4 * age);
    return (
      Math.sin(2 * Math.PI * freq * age) * 0.6 +
      Math.sin(2 * Math.PI * freq * 2 * age) * 0.25 +
      Math.sin(2 * Math.PI * freq * 3.01 * age) * 0.12
    ) * env;
  }

  // Чаргын хонхны шуугиан: нэг туйлт дээд давтамжийн шүүлтүүр
  let hp = 0;
  let prevNoise = 0;

  for (let i = 0; i < n; i++) {
    const t = i / RATE;

    /* --- дэвсгэр аккорд --- */
    const ci = Math.floor(t / bar) % chords.length;
    const inBar = (t % bar) / bar;
    const swell = Math.sin(Math.PI * inBar) * 0.6 + 0.4;
    let pad = 0;
    for (const st of chords[ci]) {
      const f = note(st);
      pad += Math.sin(2 * Math.PI * f * t) * 0.3;
      pad += Math.sin(2 * Math.PI * f * 2 * t) * 0.07;
    }

    /* --- хонхон аялгуу --- */
    const inPhrase = t % phrase;
    let lead = 0;
    for (const h of hits) {
      const age = inPhrase - h.start;
      if (age >= 0 && age < h.dur + 0.4) lead += bell(note(h.semi + 12), age) * 0.3;
    }

    /* --- чаргын хонх --- */
    // Найман хуваалт тутамд нэг цохилт. Бүтэн цохилт дээр арай чанга.
    const sinceHit = t % eighth;
    const hitIndex = Math.floor(t / eighth);
    const accent = hitIndex % 2 === 0 ? 1 : 0.62;
    const noise = Math.random() * 2 - 1;
    // Дээд давтамж үлдээх энгийн шүүлтүүр: шинэ дээжээс хуучныг хасна
    hp = 0.86 * (hp + noise - prevNoise);
    prevNoise = noise;
    const jingleEnv = Math.exp(-26 * sinceHit);
    const jingle = hp * jingleEnv * accent * 0.26;

    /* --- холих --- */
    // 0.8: хонх сонсогдохуйц байх ёстой. Энэ утгыг багасгавал арын хөгжим
    // дахиад л алга болно. Оргил нь 0.53 орчим тул таслагдахгүй.
    const fade = Math.min(1, t / 1.5, (seconds - t) / 1.5);
    out[i] = (pad * 0.2 * swell + lead + jingle) * 0.8 * Math.max(0, fade);
  }
  return out;
}

/**
 * ТАНИХАД ХЯЛБАР шинэ жилийн ая: "Jingle Bells".
 *
 * ЗОХИОГЧИЙН ЭРХ: энэ аяыг James Lord Pierpont 1857 онд бичсэн тул аль эрт
 * олон нийтийн өмч болсон. Хамгаалагдсан зүйл нь тодорхой нэг ХӨГЖМИЙН
 * БИЧЛЭГ (Frank Sinatra-гийнх гэх мэт), харин АЯ нь чөлөөтэй. Тиймээс
 * доорх шиг өөрсдөө ноот нь тоглуулахад Instagram-ын зохиогчийн эрхийн
 * шалгуурт унахгүй. Татсан дуу хэрэглэвэл л асуудал үүснэ.
 */
function makeJingleBed(seconds = 35) {
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(n);

  const BPM = 96;
  const beat = 60 / BPM;
  const eighth = beat / 2;
  const bar = beat * 4;

  // До мажор. [хагас тон A4-ээс, урт найман хуваалтаар]
  // C5=3 D5=5 E5=7 F5=8 G5=10
  const E = 7, G = 10, C = 3, D = 5, F = 8;
  const tune = [
    // "Jingle bells, jingle bells, jingle all the way"
    [E, 2], [E, 2], [E, 4],
    [E, 2], [E, 2], [E, 4],
    [E, 2], [G, 2], [C, 3], [D, 1], [E, 8],
    // "Oh what fun it is to ride in a one horse open sleigh"
    [F, 2], [F, 2], [F, 3], [F, 1],
    [F, 2], [E, 2], [E, 2], [E, 1], [E, 1],
    [E, 2], [D, 2], [D, 2], [E, 2],
    [D, 4], [G, 4],
  ];

  // Нэг мөрт 8 найман хуваалт. Аккорд мөр тутамд солигдоно.
  const C3 = [-21, -17, -14], F2 = [-28, -24, -21], G2 = [-26, -22, -19];
  const barChords = [C3, C3, C3, C3, F2, C3, G2, C3];

  const hits = [];
  let cursor = 0;
  for (const [semi, len] of tune) {
    hits.push({ start: cursor * eighth, dur: len * eighth, semi });
    cursor += len;
  }
  const phrase = cursor * eighth;

  function bell(freq, age) {
    const env = Math.exp(-2.8 * age);
    return (
      Math.sin(2 * Math.PI * freq * age) * 0.6 +
      Math.sin(2 * Math.PI * freq * 2 * age) * 0.22 +
      Math.sin(2 * Math.PI * freq * 3.01 * age) * 0.1
    ) * env;
  }

  let hp = 0;
  let prevNoise = 0;

  for (let i = 0; i < n; i++) {
    const t = i / RATE;

    /* дэвсгэр аккорд */
    const bi = Math.floor(t / bar) % barChords.length;
    const inBar = (t % bar) / bar;
    const swell = Math.sin(Math.PI * inBar) * 0.5 + 0.5;
    let pad = 0;
    for (const st of barChords[bi]) {
      pad += Math.sin(2 * Math.PI * note(st) * t) * 0.3;
      pad += Math.sin(2 * Math.PI * note(st) * 2 * t) * 0.07;
    }

    /* аялгуу */
    const inPhrase = t % phrase;
    let lead = 0;
    for (const h of hits) {
      const age = inPhrase - h.start;
      if (age >= 0 && age < h.dur + 0.45) lead += bell(note(h.semi + 12), age) * 0.32;
    }

    /* чаргын хонх */
    const sinceHit = t % eighth;
    const accent = Math.floor(t / eighth) % 2 === 0 ? 1 : 0.6;
    const noise = Math.random() * 2 - 1;
    hp = 0.86 * (hp + noise - prevNoise);
    prevNoise = noise;
    const jingle = hp * Math.exp(-26 * sinceHit) * accent * 0.22;

    const fade = Math.min(1, t / 1.2, (seconds - t) / 1.2);
    out[i] = (pad * 0.18 * swell + lead + jingle) * 0.8 * Math.max(0, fade);
  }
  return out;
}

/** Хадмал солигдох үеийн богино "поп". */
function makePop() {
  const n = Math.round(0.14 * RATE);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const env = Math.exp(-38 * t);
    const f = 880 - 520 * (i / n); // өндрөөс нам руу
    out[i] = Math.sin(2 * Math.PI * f * t) * env * 0.55;
  }
  return out;
}

/** Дүр зураг солигдох "вүүш": шүүсэн чимээ нэмэгдээд буурна. */
function makeWhoosh() {
  const n = Math.round(0.6 * RATE);
  const out = new Float32Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n;
    const noise = Math.random() * 2 - 1;
    // Нэг туйлт доод давтамжийн шүүлтүүр, цэглэлт нь аажмаар нээгдэнэ
    const a = 0.02 + 0.3 * p;
    lp += a * (noise - lp);
    const env = Math.sin(Math.PI * p) ** 2;
    out[i] = lp * env * 0.5;
  }
  return out;
}

fs.mkdirSync(OUT, { recursive: true });
const files = [
  ['bed.wav', makeBed()],
  ['bed-festive.wav', makeFestiveBed()],
  ['bed-jingle.wav', makeJingleBed()],
  ['pop.wav', makePop()],
  ['whoosh.wav', makeWhoosh()],
];
for (const [name, samples] of files) {
  const bytes = writeWav(path.join(OUT, name), samples);
  console.log(`  ${name}  ${(samples.length / RATE).toFixed(2)}s  ${(bytes / 1024).toFixed(0)} KB`);
}
console.log(`\nБэлэн -> reel/public/audio/`);
