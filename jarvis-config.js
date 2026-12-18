// ── JARVIS CONFIG — НЭГ Л ЭХ СУРВАЛЖ ──────────────────────────────
// Шалгалтын огноо/түвшинг ЗӨВХӨН ЭНД сольж бүх апп шинэчлэгдэнэ.
// (index.html, hsk.html, chat.html, gemini.js бүгд эндээс уншина)
//
// Сервер талын хувилбарууд (тус тусдаа deploy тул энд ирж чадахгүй):
//   webhook/api/telegram.js, webhook/api/hsk3-coach.js, functions/index.js
//   — файл бүрийн дээд талд EXAM_DATE_ISO const бий, тэндээ соль.

// Firebase project config — БАС НЭГ Л ЭХ СУРВАЛЖ (өмнө нь 3 файлд давхардсан байсан).
// firebase-config.js, login.html, learn.html бүгд эндээс уншина.
// АНХААР: firebase-config.js-ээс ӨМНӨ ачаалагдсан байх ёстой.
window.FIREBASE_CONFIG = {
  apiKey:            "AIzaSyA0AwSRMmKQsRfLoY9CreGKrm3CXn0FHTc",
  authDomain:        "jarvis-bileg.firebaseapp.com",
  projectId:         "jarvis-bileg",
  storageBucket:     "jarvis-bileg.firebasestorage.app",
  messagingSenderId: "59304492638",
  appId:             "1:59304492638:web:9da4e7ceac790d1254becf"
};

// HSK4 (шинэ HSK 3.0) — 2027-01-09. 12/13-ны HSK5 тохиргоо хуучирсан байв.
// jarvis-brain.js-ийн EXAM-тай ижил байлга. (Цаг нь өдрийн тооцоонд л хэрэглэгдэнэ.)
window.JARVIS_EXAM_LEVEL    = 'HSK4';
window.JARVIS_EXAM_DATE_STR = '2027-01-09';
window.JARVIS_EXAM_DATE     = new Date('2027-01-09T09:00:00+08:00');
window.JARVIS_EXAM_HSKK     = null;                                    // HSKK товлоогүй
window.JARVIS_CSCA_DATE     = new Date('2027-01-23T14:00:00+08:00');   // CSCA: 专业中文 14:00, математик 17:00
window.JARVIS_EXAM_TARGET   = 240;                                     // 300-аас зорилтот оноо
window.JARVIS_EXAM_LABEL    = window.JARVIS_EXAM_LEVEL + ' — ' + window.JARVIS_EXAM_DATE_STR;

// ── ӨДРИЙН ЗААГ — ОРОН НУТГИЙН ЦАГААР ────────────────────────────
// toISOString() нь UTC өгдөг. Шанхай UTC+8 тул орон нутгийн
// 00:00–08:00 цагт хийсэн зүйл "өчигдөр" гэж бүртгэгдэж,
// streak тасарч, өдрийн бүртгэл буруу өдөрт ордог байв.
window.jarvisDay = function (d) {
  d = d || new Date();
  return d.getFullYear() + '-' +
         String(d.getMonth() + 1).padStart(2, '0') + '-' +
         String(d.getDate()).padStart(2, '0');
};

// Шалгалт хүртэл үлдсэн хоног (хамгийн багадаа 0)
window.jarvisExamDays = function () {
  return Math.max(0, Math.floor((window.JARVIS_EXAM_DATE - Date.now()) / 86400000));
};

// Хуудасны зам: Electron-д .html өргөтгөлтэй, вэбэд өргөтгөлгүй
// (Cloudflare /learn.html → /learn redirect хийдэг тул вэбэд өргөтгөлгүй нь зөв)
window.jarvisHref = function (name) {
  return window.jarvisAPI ? name + '.html' : name;
};

// ── MIGRATION (2026-07): Railway унтарсан ─────────────────────────
// Хуучин Railway proxy override localStorage-д үлдсэн бол автоматаар
// цэвэрлэнэ → бүх хуудас шинэ Vercel default руу залгагдана.
try {
  const _oldProxy = localStorage.getItem('jarvis_proxy_url') || '';
  if (/railway\.app/i.test(_oldProxy)) {
    localStorage.removeItem('jarvis_proxy_url');
    console.log('[Migration] Хуучин Railway proxy URL цэвэрлэгдлээ');
  }
} catch {}

// ── MIGRATION (2026-09): ЖОЛОО widget устгагдсан ──────────────────
// Хуучин жолооны сургуулийн дата localStorage-д үлдсэн бол цэвэрлэнэ.
try {
  if (localStorage.getItem('jarvis_driving') !== null) {
    localStorage.removeItem('jarvis_driving');
    console.log('[Migration] Жолооны widget-ийн үлдэгдэл дата цэвэрлэгдлээ');
  }
} catch {}
