// ---------------------------------------------------------------------------
// meta.js
// Meta Graph API-тай ажиллах хуваалцсан хэрэгслүүд.
// KHAN AI (scripts/publish.js) болон LFS (lfs/publish.js) хоёул эндээс уншина.
//
// Зураг: hosting ХЭРЭГГҮЙ. Facebook зургийн файлыг шууд (multipart) хүлээж авдаг
// тул published=false-оор тавиад, буцаж ирэх scontent.fbcdn.net хаягийг
// Instagram-д дамжуулна. Facebook нь JPEG болгож хувиргадаг тул IG-ийн шаардлага
// ч автоматаар биелнэ.
//
// Видео: мөн hosting хэрэггүй. rupload.facebook.com руу шууд (resumable) явуулна.
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import path from 'node:path';

/** Орчны хувьсагчийн нэрийг хэд хэдэн янзаар дэмжинэ. */
export function pickEnv(...names) {
  for (const n of names) {
    const v = process.env[n];
    if (v && v.trim()) return v.trim();
  }
  return '';
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function metaConfig() {
  const version = pickEnv('META_API_VERSION', 'FB_API_VERSION') || 'v21.0';
  return {
    version,
    graphBase: `https://graph.facebook.com/${version}`,
    uploadBase: `https://rupload.facebook.com`,
    token: pickEnv('META_ACCESS_TOKEN', 'ACCESS_TOKEN_META', 'FB_PAGE_TOKEN_AI_OFFICE', 'FB_PAGE_TOKEN'),
    pageId: pickEnv('FB_PAGE_ID', 'FACEBOOK_PAGE_ID'),
    igUserId: pickEnv('IG_USER_ID', 'INSTAGRAM_BUSINESS_ID'),
  };
}

async function handle(res, label) {
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const e = json.error ?? {};
    throw new Error(
      `Graph ${label} -> ${res.status}: ${e.message ?? 'тодорхойгүй алдаа'}` +
        (e.error_user_msg ? ` (${e.error_user_msg})` : '') +
        (e.code ? ` [code ${e.code}${e.error_subcode ? '/' + e.error_subcode : ''}]` : ''),
    );
  }
  return json;
}

/** GET эсвэл POST хүсэлт. */
export async function graph(cfg, method, pathname, params = {}, token = null) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    body.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  }
  body.set('access_token', token ?? cfg.token);

  const res =
    method === 'GET'
      ? await fetch(`${cfg.graphBase}/${pathname}?${body}`)
      : await fetch(`${cfg.graphBase}/${pathname}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body,
        });
  return handle(res, `${method} ${pathname}`);
}

/** Файлыг multipart-аар шууд илгээнэ (зураг). */
export async function graphUpload(cfg, pathname, filePath, params = {}, token = null) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    fd.set(k, String(v));
  }
  const buf = fs.readFileSync(filePath);
  const type = /\.jpe?g$/i.test(filePath) ? 'image/jpeg' : 'image/png';
  fd.set('source', new Blob([buf], { type }), path.basename(filePath));
  fd.set('access_token', token ?? cfg.token);

  const res = await fetch(`${cfg.graphBase}/${pathname}`, { method: 'POST', body: fd });
  return handle(res, `UPLOAD ${pathname}`);
}

/** Видеоны resumable upload (rupload.facebook.com). */
export async function rupload(url, token, buf) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(buf.length) },
    body: buf,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false || json.error) {
    throw new Error(`rupload ${res.status}: ${JSON.stringify(json).slice(0, 220)}`);
  }
  return json;
}

/**
 * Page руу постлоход Page token хэрэгтэй. Өгөгдсөн token нь user token бол
 * Page-ийнхийг нь гаргаж авна, аль хэдийн Page token бол хэвээр нь буцаана.
 */
export async function pageToken(cfg) {
  if (!cfg.pageId) return cfg.token;
  try {
    const d = await graph(cfg, 'GET', cfg.pageId, { fields: 'access_token,name' });
    return d.access_token || cfg.token;
  } catch {
    return cfg.token;
  }
}

/**
 * Зургуудыг Facebook Page руу published=false-оор байршуулж, тус бүрийн
 * нээлттэй CDN хаягийг буцаана. Instagram-д тэр хаягийг дамжуулна.
 * @returns {Promise<{file:string,fbid:string,publicUrl:string}[]>}
 */
export async function uploadPhotos(cfg, dir, files, token = null) {
  const out = [];
  for (const [i, file] of files.entries()) {
    const full = path.join(dir, file);
    const photo = await graphUpload(cfg, `${cfg.pageId}/photos`, full, { published: 'false' }, token);
    const meta = await graph(cfg, 'GET', photo.id, { fields: 'images' }, token);
    const best = (meta.images ?? []).slice().sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
    if (!best?.source) throw new Error(`Зургийн нээлттэй хаяг олдсонгүй (photo ${photo.id}).`);
    console.log(`  [${i + 1}/${files.length}] ${file} -> ${photo.id} (${best.width}px)`);
    out.push({ file, fbid: photo.id, publicUrl: best.source });
  }
  return out;
}

/** IG container боловсруулж дуусахыг хүлээнэ. */
export async function waitContainer(cfg, containerId, { tries = 40, waitMs = 8000 } = {}) {
  for (let i = 0; i < tries; i++) {
    const st = await graph(cfg, 'GET', containerId, { fields: 'status_code,status' });
    if (st.status_code === 'FINISHED') return;
    if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') {
      throw new Error(`IG container ${st.status_code}: ${st.status ?? ''}`);
    }
    if (i % 3 === 0) console.log(`  ...${st.status_code ?? 'IN_PROGRESS'}`);
    await sleep(waitMs);
  }
  throw new Error('IG container бэлэн болсонгүй (хугацаа дууслаа).');
}
