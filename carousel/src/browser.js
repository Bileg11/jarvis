// ---------------------------------------------------------------------------
// Chrome-ийг ХАЙЖ олдог resolver.
// Зорилго: шинээр browser татахгүйгээр (0 MB, 0 MNT) системд байгаа Chrome-ыг
// дахин ашиглах. macOS, Windows, GitHub Actions (ubuntu) гуравт ажиллана.
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const WIN = process.platform === 'win32';

/** Windows дээрх браузеруудын ердийн суултын замууд. */
function windowsCandidates() {
  const roots = [
    process.env.LOCALAPPDATA,
    process.env.PROGRAMFILES,
    process.env['PROGRAMFILES(X86)'],
  ].filter(Boolean);

  // [дэд зам, exe нэр] — Edge бараг бүх Windows дээр байдаг тул бас хайна.
  const apps = [
    ['Google\\Chrome\\Application', 'chrome.exe'],
    ['Chromium\\Application', 'chrome.exe'],
    ['BraveSoftware\\Brave-Browser\\Application', 'brave.exe'],
    ['Microsoft\\Edge\\Application', 'msedge.exe'],
  ];

  const out = [];
  for (const root of roots) {
    for (const [sub, exe] of apps) out.push(path.join(root, sub, exe));
  }
  return out;
}

const CANDIDATES = [
  // 0) Хэрэглэгчийн заасан
  process.env.PUPPETEER_EXECUTABLE_PATH,
  process.env.CHROME_PATH,

  // 1) macOS
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',

  // 2) Linux / GitHub Actions runner
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/snap/bin/chromium',

  // 3) Windows
  ...(WIN ? windowsCandidates() : []),
].filter(Boolean);

/** puppeteer cache дотроос (хэрэв татсан бол) chrome хайх. */
function fromPuppeteerCache() {
  const roots = [
    process.env.PUPPETEER_CACHE_DIR,
    path.join(os.homedir(), '.cache', 'puppeteer'),
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
    ...(process.env.LOCALAPPDATA ? [path.join(process.env.LOCALAPPDATA, 'puppeteer')] : []),
  ].filter(Boolean);

  // Windows дээр ижил файлууд .exe өргөтгөлтэй байна.
  const NAMES = new Set([
    'Google Chrome for Testing',
    'chrome-headless-shell',
    'chrome',
    'headless_shell',
    'chrome.exe',
    'chrome-headless-shell.exe',
    'headless_shell.exe',
  ]);

  const found = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    const stack = [root];
    let guard = 0;
    while (stack.length && guard++ < 4000) {
      const dir = stack.pop();
      let entries;
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) stack.push(full);
        else if (NAMES.has(e.name)) found.push(full);
      }
    }
  }
  return found;
}

function usable(p) {
  try {
    const st = fs.statSync(p);
    if (!st.isFile()) return false;
    // Windows-д POSIX-ийн "ажиллуулах" бит байхгүй — файл байгаа нь хангалттай.
    if (WIN) return true;
    return (st.mode & 0o111) !== 0;
  } catch {
    return false;
  }
}

/** Платформ бүрийн заавар. */
function helpLines() {
  if (WIN) {
    return [
      '  1) Google Chrome суулга: https://www.google.com/chrome/',
      '     (Windows-ийн Microsoft Edge ч бас тохирно — ихэвчлэн суусан байдаг.)',
      '  2) Эсвэл замыг нь өөрөө заа (PowerShell):',
      '     $env:PUPPETEER_EXECUTABLE_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"',
      '  3) Эсвэл жижиг headless shell тат (~140MB):',
      '     npx @puppeteer/browsers install chrome-headless-shell@stable',
    ];
  }
  if (process.platform === 'darwin') {
    return [
      '  1) macOS дээр Google Chrome суулга: https://www.google.com/chrome/',
      '  2) Эсвэл замыг нь өөрөө заа:',
      '     export PUPPETEER_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"',
      '  3) Эсвэл жижиг headless shell тат (~140MB):',
      '     npx @puppeteer/browsers install chrome-headless-shell@stable',
    ];
  }
  return [
    '  1) Chrome суулга: sudo apt-get install -y google-chrome-stable',
    '  2) Эсвэл замыг нь өөрөө заа:',
    '     export PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome',
    '  3) Эсвэл жижиг headless shell тат (~140MB):',
    '     npx @puppeteer/browsers install chrome-headless-shell@stable',
  ];
}

/**
 * Ажиллах Chrome-ийн замыг буцаана.
 * @throws олдоогүй бол тодорхой заавартай error
 */
export function findChrome() {
  for (const p of CANDIDATES) {
    if (usable(p)) return p;
  }
  for (const p of fromPuppeteerCache()) {
    if (usable(p)) return p;
  }
  throw new Error(['Chrome олдсонгүй.', '', 'Шийдэл (аль нэгийг сонго):', ...helpLines()].join('\n'));
}

/**
 * Хөнгөн тохиргоотой browser нэгж. 2015 MacBook / 8GB RAM-д тохируулсан:
 * GPU off, shared memory /tmp-д, extension/background процессгүй.
 */
export async function launch(puppeteer) {
  const executablePath = findChrome();
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    protocolTimeout: 180_000,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-sync',
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--allow-file-access-from-files',
      '--mute-audio',
      '--font-render-hinting=none',
      '--force-color-profile=srgb',
    ],
  });
  return { browser, executablePath };
}
