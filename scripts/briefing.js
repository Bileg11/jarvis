const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore }        = require('firebase-admin/firestore');
const fetch = (...a) => import('node-fetch').then(({ default: f }) => f(...a));

// ── TIMEZONE: Shanghai (UTC+8) ────────────────────────────────────
const now   = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Ulaanbaatar' }));
const hour  = now.getHours();
const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
const DAYS  = ['Ням','Даваа','Мягмар','Лхагва','Пүрэв','Баасан','Бямба'];
const timeLabel = hour < 12 ? 'Өглөө' : hour < 18 ? 'Өдөр' : 'Орой';

// ── FIREBASE ADMIN ────────────────────────────────────────────────
const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
initializeApp({ credential: cert(sa) });
const db = getFirestore();

// ── AI — Gemini (GitHub Models 2026-07-30-нд хаагдсан) ───────────
const { ask } = require('./ai');

const SYSTEM = `Чи бол JARVIS — Билэгийн хувийн AI туслах. Билэг: 19 настай Монгол залуу, Шанхайд амьдардаг, SHUTCM-д хятад хэл сурч байгаа. Зорилго: HSK4 болон CSCA шалгалт өгч их сургуульд орох, LFS Shanghai бизнес, тогтмол фитнесс. Монголоор 2-3 өгүүлбэр. Тодорхой тоо. Шулуун, урам зориг өгөхүйц. Нэг конкрет үйлдэл санал болго.`;

async function callAI(prompt) {
  const text = await ask({ system: SYSTEM, prompt, max_tokens: 250, temperature: 0.85 });
  if (text) console.log('[Jarvis] Gemini ✓');
  else      console.log('[Jarvis] AI байхгүй — fallback');
  return text;
}

// ── FALLBACK MESSAGE ──────────────────────────────────────────────
function buildFallbackMessage(score, done, water, routine, exStreak, hzStreak) {
  const items = [];
  if (!routine.exercise) items.push('дасгал хий');
  if (!routine.hanzi)    items.push('汉字 давта');
  if (!routine.read)     items.push('ном унши');
  if (!routine.journal)  items.push('journal бич');
  if (water < 2000)      items.push(`ус ${2000-water}ml уу`);

  const next = items[0] || 'бүгдийг гүйцэтгэлээ 🎉';
  return `Score ${score}/100 | ${done}/4 routine. Дасгал ${exStreak}🔥 | 汉字 ${hzStreak}🔥. Дараагийн алхам: ${next}.`;
}

// ── STREAK HELPER ─────────────────────────────────────────────────
async function getStreak(uid, key) {
  let streak = 0;
  for (let i = 0; i < 14; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const ds = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    const snap = await db.doc(`users/${uid}/routines/${ds}`).get();
    if (!snap.exists) break;
    const done = key === 'water' ? (snap.data().water || 0) >= 8 : !!snap.data()[key];
    if (done) streak++;
    else break;
  }
  return streak;
}

// ── MAIN ──────────────────────────────────────────────────────────
async function main() {
  const uid = process.env.USER_UID;
  if (!uid) throw new Error('USER_UID secret байхгүй байна');

  console.log(`[Jarvis] ${today} ${hour}:00 (${timeLabel}) — briefing эхлэв`);

  const [routineSnap, logSnap, missSnap, commentLogSnap] = await Promise.all([
    db.doc(`users/${uid}/routines/${today}`).get(),
    db.doc(`users/${uid}/logs/${today}`).get(),
    db.doc(`users/${uid}/meta/missions`).get(),
    db.doc(`users/${uid}/marketing/commentLog`).get(),
  ]);

  const routine  = routineSnap.exists ? routineSnap.data()           : {};
  const log      = logSnap.exists     ? logSnap.data()               : {};
  const missions = missSnap.exists    ? (missSnap.data().list || []) : [];

  // Өдрийн comment лог (зөвхөн орой харуулна)
  const todayComments = commentLogSnap.exists ? (commentLogSnap.data()?.[today] || []) : [];

  const water   = log.water?.total_ml || 0;
  const sleep   = log.sleep?.hours    || null;
  const done    = ['exercise','hanzi','read','journal'].filter(k => routine[k]).length;
  const score   = Math.min(100,
    Math.round((water/2000*25) + (routine.exercise?20:0) +
               (routine.hanzi?20:0)  + (routine.read?15:0) + (routine.journal?10:0)));

  const lfs     = missions.find(m => m.id === 'lfs')     || { val:0, max:100 };
  const hanziM  = missions.find(m => m.id === 'hanziw')  || { val:0, max:300 };
  const fitness = missions.find(m => m.id === 'fitness') || { val:0, max:30  };

  const [exStreak, hzStreak] = await Promise.all([
    getStreak(uid, 'exercise'),
    getStreak(uid, 'hanzi'),
  ]);

  // Орой дээр comment brief нэмнэ
  const commentSection = (timeLabel === 'Орой' && todayComments.length > 0)
    ? `\nIG Comment: ${todayComments.length} comment хариулав\n${todayComments.slice(0,3).map(c=>`  • @${c.username}: "${c.text.slice(0,50)}"`).join('\n')}`
    : '';

  const prompt =
`[${timeLabel} ${hour}:00 | ${DAYS[now.getDay()]}]
Score: ${score}/100 | Routine: ${done}/4
Ус: ${water}ml/2000ml (${Math.round(water/20)}%) | Нойр: ${sleep ? sleep.toFixed(1)+'ц' : 'бүртгэгдээгүй'}
Дасгал: ${routine.exercise?'✓':'✗'} (${exStreak}хоног🔥) | 汉字: ${routine.hanzi?'✓':'✗'} (${hzStreak}хоног🔥)
Унших: ${routine.read?'✓':'✗'} | Journal: ${routine.journal?'✓':'✗'}
LFS: ${lfs.val}/${lfs.max} хэрэглэгч | HSK4: ${hanziM.val}/300 үг | Workout: ${fitness.val}/30${commentSection}`;

  const aiMsg   = await callAI(prompt);
  const message = aiMsg || buildFallbackMessage(score, done, water, routine, exStreak, hzStreak);

  if (!aiMsg) console.log('[Jarvis] AI хариу өгсөнгүй — fallback ашигласан');
  console.log(`[Jarvis] Message: ${message}`);

  await db.doc(`users/${uid}/briefings/latest`).set({
    message,
    hour,
    date:      today,
    score,
    ai:        !!aiMsg,
    timestamp: new Date().toISOString()
  });
  console.log('[Jarvis] Firestore ✓');

  // ── TELEGRAM ─────────────────────────────────────────────────
  // Workflow (jarvis.yml) нь TELEGRAM_BOT_TOKEN_JARVIS / TELEGRAM_ID гэж дамжуулдаг.
  // Хуучин нэрийг (TELEGRAM_TOKEN / TELEGRAM_CHAT_ID) нөөц болгон үлдээв.
  const token  = process.env.TELEGRAM_BOT_TOKEN_JARVIS || process.env.TELEGRAM_TOKEN;
  const chatId = process.env.TELEGRAM_ID || process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId || token === 'PASTE_HERE') {
    console.error('[Jarvis] Telegram тохиргоогүй: TELEGRAM_BOT_TOKEN_JARVIS / TELEGRAM_ID secret алга');
    process.exit(1);
  }
  {
    const icons = { 'Өглөө':'🌅', 'Өдөр':'☀️', 'Орой':'🌙' };
    const label = aiMsg ? '' : ' _(fallback)_';
    const text  = `${icons[timeLabel]} <b>JARVIS</b> · ${timeLabel}${label}\n\n${message}\n\n<i>Score: ${score}/100</i>`;
    const res   = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' })
    });
    const data = await res.json();
    if (data.ok) console.log('[Jarvis] Telegram ✓');
    else { console.error('[Jarvis] Telegram алдаа:', data.description); process.exit(1); }
  }
}

main().catch(err => {
  console.error('[Jarvis] Алдаа:', err.message);
  process.exit(1);
});
