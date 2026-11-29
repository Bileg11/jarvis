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
  ['pop.wav', makePop()],
  ['whoosh.wav', makeWhoosh()],
];
for (const [name, samples] of files) {
  const bytes = writeWav(path.join(OUT, name), samples);
  console.log(`  ${name}  ${(samples.length / RATE).toFixed(2)}s  ${(bytes / 1024).toFixed(0)} KB`);
}
console.log(`\nБэлэн -> reel/public/audio/`);
