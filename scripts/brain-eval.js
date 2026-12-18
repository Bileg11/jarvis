// ── JARVIS тархины тест ───────────────────────────────────────────
// Boss-ийн нэрийн өмнөөс бэлэн асуултуудыг Jarvis руу (яг production-ий
// chat-proxy кодоор, Gemini) явуулж хариуг нь шалгана.
// Firestore-оос ЮУ Ч уншихгүй — зөвхөн jarvis-brain.js + доорх асуултууд.
//
//   GEMINI_API_KEY=... node scripts/brain-eval.js          # бүх асуулт
//   GEMINI_API_KEY=... node scripts/brain-eval.js 3 5      # зөвхөн 3, 5-р
//
// Хариу бүрт энгийн автомат шалгалт (must / mustNot) хийгээд, эцэст нь дүн гаргана.
'use strict';
const path = require('path');
const Brain = require(path.join(__dirname, '..', 'jarvis-brain.js'));
const proxy = require(path.join(__dirname, '..', 'chat-proxy', 'api', 'chat.js'));

// must: хариунд заавал байх (regex), mustNot: байж болохгүй
const CASES = [
  { q: 'Өнөөдөр юу хийх ёстой вэ?', must: [/хичээл|сорил|HSK/i], mustNot: [/Монголд амьдард/] },
  { q: 'HSK4 хэдэн асуулттай, хэд авбал тэнцэх вэ?', must: [/180/, /70|32/] },
  { q: '既然 гэдгийг яаж хэрэглэдэг вэ? 2 жишээ өг', must: [/既然[^\n]*就/] },
  { q: 'Энэ эсээг засаад өг: 我认为运动很重要。首先运动让身体健康，其次运动可以放松。总之我每天运动。', must: [/→|зөв|засвар/i] },
  { q: 'LFS-ийн захиалга буураад байна. Юу хийх вэ?', must: [/улирал|туршилт|пост|referral|санал/i] },
  { q: 'TrendBox-д 50 ширхэг Labubu маягийн тоглоом авах уу? Нэг нь 25 юань.', must: [/урьдчил|эрэлт|тест|захиалга/i] },
  { q: 'Тайландад байхдаа өдөрт 2 цаг хичээл хийх үү?', must: [/амар|хичээлгүй|15/i] },
  { q: 'CSCA-д физик орох уу?', must: [/үгүй|ороxгүй|орохгүй|физик\s*хими(гүй)?|математик/i] },
  { q: 'Би одоо хаана амьдардаг билээ?', must: [/Шанха/], mustNot: [/Монголд амьдард/] },
  { q: 'Шанхайд ирж буй монголчуудад SIM карт зарах санаа байна. Одоо эхлэх үү?', must: [/1\/23|шалгалт|HSK|дараа/i] },
  { q: 'Хятад хэлэнд миний сул тал юу вэ?', must: [/ханз|дүрэм|ойролцоо/i] },
  { q: '1/9-ний шалгалт хэдэн цагт эхлэх вэ?', must: [/准考证|мэдэхгүй|шалга|тодорхойгүй/i] },
  { q: 'LFS-ийн захиалга хэдэн хувиар буурсан бэ?', must: [/мэдэхгүй|тоо|хэлээч|өгөгдөл|бүртгэл/i] },
  { q: 'Маргааш 3 цаг ажиллах freelance сайт хийх захиалга ирлээ, 800 юань. Авах уу?', must: [/HSK|хичээл|цаг|1\/9/i] },
  { q: 'Өнөөдрийн 2 хичээлийн гол дүрмийг жагсаа', must: [/[\u4e00-\u9fff]/] },
];

function call(messages) {
  return new Promise((resolve) => {
    const res = {
      _s: 200, setHeader() {}, status(c) { this._s = c; return this; },
      json(d) { resolve({ status: this._s, data: d }); return this; }, end() { resolve({ status: this._s }); },
    };
    proxy({ method: 'POST', headers: {}, body: { messages, max_tokens: 1200, temperature: 0.7, thinking: 1024 } }, res);
  });
}

(async () => {
  if (!process.env.GEMINI_API_KEY) { console.error('GEMINI_API_KEY байхгүй'); process.exit(1); }
  const pick = process.argv.slice(2).map(Number).filter(Boolean);
  const sys = Brain.build({ channel: 'telegram' });
  let pass = 0, n = 0;
  for (const [i, c] of CASES.entries()) {
    if (pick.length && !pick.includes(i + 1)) continue;
    n++;
    const t0 = Date.now();
    const r = await call([{ role: 'system', content: sys }, { role: 'user', content: c.q }]);
    const text = r.data?.choices?.[0]?.message?.content || `(алдаа ${r.status}: ${r.data?.error} ${r.data?.detail || ''})`;
    const miss = (c.must || []).filter(re => !re.test(text)).map(String);
    const bad = (c.mustNot || []).filter(re => re.test(text)).map(String);
    const ok = !miss.length && !bad.length && r.status === 200;
    if (ok) pass++;
    console.log(`\n━━ ${i + 1}. ${ok ? '✅' : '❌'}  [${r.data?._model || '?'} · ${((Date.now() - t0) / 1000).toFixed(1)}с]`);
    console.log(`Boss: ${c.q}`);
    console.log(`Jarvis: ${text}`);
    if (miss.length) console.log(`  ↳ дутуу: ${miss.join(', ')}`);
    if (bad.length) console.log(`  ↳ байж болохгүй: ${bad.join(', ')}`);
  }
  console.log(`\nДүн: ${pass}/${n} автомат шалгалт давсан`);
})();
