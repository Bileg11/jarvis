#!/bin/bash
# ── Cloudflare Pages build ────────────────────────────────────────
set -e

rm -rf _site
mkdir -p _site

# Үндсэн web файлууд
cp design-system.css theme.js speak.js index.html index.css jarvis-config.js jarvis-brain.js app.js gemini.js firebase-config.js themes.js intel.js hsk4-bank.js style.css sw.js manifest.json icon.svg _site/ 2>/dev/null || true

# Шинэ бүрхүүл ба нүүр хуудас (энэ мөр дутсанаас вэб хувилбар цэсгүй болдог байв)
cp home.html jarvis-shell.css jarvis-shell.js jarvis-daily.js _site/ 2>/dev/null || true

# Дуу хоолой ба дүр — Jarvis монголоор чангаар ярина
cp jarvis-voice.js jarvis-avatar.js voice.html _site/ 2>/dev/null || true

# HTML хуудаснууд
cp chat.html profile.html tracker.html guide.html life.html dashboard.html hsk.html hsk5.html finance.html hsk-signup.html learn.html login.html _site/ 2>/dev/null || true

# HSK5 систем — хөдөлгүүр + HSK 3.0 дата
cp hsk5.js _site/ 2>/dev/null || true
mkdir -p _site/data/hsk3 && cp data/hsk3/*.json _site/data/hsk3/ 2>/dev/null || true

# Ханз app
cp hsk-vocab.js hsk-vocab-45.js _site/ 2>/dev/null || true

# Icons
cp icon-192.png icon-512.png apple-touch-icon.png _site/ 2>/dev/null || true

# Assets
cp -r assets _site/assets 2>/dev/null || true

# Хуучин самбар /index дээр хэвээр (анхны тохиргоо мөн тэнд байдаг).
# Сайтын үндэс дээр шинэ нүүр гарна — доорх _redirects үүнийг хийнэ.
cp home.html _site/404.html 2>/dev/null || true

# ── CACHE-BUST ───────────────────────────────────────────────────
BUILD_ID=$(date +%s)
for f in _site/*.html _site/404.html; do
  [ -f "$f" ] && sed -i.bak -E "s|(src=\"[a-zA-Z0-9_./-]+\.js)\"|\1?b=${BUILD_ID}\"|g; s|(href=\"[a-zA-Z0-9_./-]+\.css)\"|\1?b=${BUILD_ID}\"|g" "$f" && rm -f "$f.bak"
done

# ── MINIFY JS ───────────────────────────────────────────────────
echo "📦 Minifying JS..."
for f in _site/jarvis-config.js _site/jarvis-shell.js _site/jarvis-daily.js _site/jarvis-voice.js _site/jarvis-avatar.js _site/app.js _site/gemini.js _site/firebase-config.js _site/intel.js _site/themes.js _site/hsk4-bank.js; do
  [ -f "$f" ] && npx terser "$f" --compress --mangle --output "$f" 2>/dev/null && echo "  ✓ $(basename $f)" || true
done

# ── MINIFY HTML ─────────────────────────────────────────────────
echo "📦 Minifying HTML..."
for f in _site/*.html; do
  [ -f "$f" ] && npx html-minifier-terser "$f" \
    --collapse-whitespace \
    --remove-comments \
    --minify-js true \
    --minify-css true \
    --output "$f" 2>/dev/null && echo "  ✓ $(basename $f)" || true
done

# ── HEADERS ─────────────────────────────────────────────────────
cat > _site/_headers <<'HEADERS'
/
  Cache-Control: no-cache, must-revalidate
/*.html
  Cache-Control: no-cache, must-revalidate
/*.js
  Cache-Control: public, max-age=31536000, immutable
/*.css
  Cache-Control: public, max-age=31536000, immutable
/*.png
  Cache-Control: public, max-age=31536000, immutable
/data/*
  Cache-Control: public, max-age=600, must-revalidate
HEADERS

# ── REDIRECTS ───────────────────────────────────────────────────
cat > _site/_redirects <<'REDIRECTS'
/              /home.html 200
/hsk-app       /hsk-signup.html 302
/start         /hsk-signup.html 302
REDIRECTS

echo ""
echo "✅ Build дууслаа (build=${BUILD_ID}):"
echo "--- Файлын хэмжээ ---"
wc -c _site/index.html _site/dashboard.html _site/app.js _site/style.css 2>/dev/null | sort -rn | head -6
