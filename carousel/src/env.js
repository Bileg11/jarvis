// ---------------------------------------------------------------------------
// env.js
// Төслийн үндсэн хавтаст байгаа .env файлыг process.env рүү ачаална.
//
// Гадны сан (dotenv) хэрэггүй. CI дээр .env байдаггүй тул чимээгүй алгасна.
// ЧУХАЛ: аль хэдийн тодорхойлогдсон хувьсагчийг ДАРЖ БИЧИХГҮЙ. Тиймээс
// `GEMINI_API_KEY=... node scripts/generate.js` гэж түр өгсөн утга, мөн
// GitHub Actions-ийн secret нь .env-ээс давуу хүчинтэй хэвээр үлдэнэ.
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ENV_PATH = path.resolve(__dirname, '..', '.env');

// KEY=value мөрүүдийг задлана. # тайлбар, хоосон мөр, хашилтыг зохицуулна.
function parse(text) {
  const out = {};
  for (let line of text.split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith('#')) continue;

    const eq = line.indexOf('=');
    if (eq < 1) continue;

    const key = line.slice(0, eq).trim().replace(/^export\s+/, '');
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = line.slice(eq + 1).trim();

    // Хашилтанд байвал дотор нь # тайлбар биш, утгын хэсэг гэж үзнэ.
    const quoted = /^(['"])([\s\S]*)\1$/.exec(value);
    if (quoted) {
      value = quoted[2];
      if (quoted[1] === '"') value = value.replace(/\\n/g, '\n');
    } else {
      const hash = value.indexOf(' #');
      if (hash !== -1) value = value.slice(0, hash).trim();
    }

    out[key] = value;
  }
  return out;
}

export function loadEnv() {
  let text;
  try {
    text = fs.readFileSync(ENV_PATH, 'utf8');
  } catch {
    return 0; // .env байхгүй нь хэвийн (CI, эсвэл export ашигласан бол)
  }

  let added = 0;
  for (const [key, value] of Object.entries(parse(text))) {
    // Аль хэдийн байгаа утгыг хөндөхгүй
    if (process.env[key] !== undefined && process.env[key] !== '') continue;
    if (!value) continue;
    process.env[key] = value;
    added += 1;
  }
  return added;
}

loadEnv();
