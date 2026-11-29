#!/usr/bin/env node
// ---------------------------------------------------------------------------
// lfs/publish.js
// output/<slug>/ доторх контентыг LFS-ийн Facebook Page + Instagram руу нийтэлнэ.
// Carousel (PNG) ба Reel (MP4) хоёуланг дэмжинэ, manifest.kind-ээр ялгана.
//
//   node lfs/publish.js                 # DRY RUN. Юу ч нийтлэхгүй.
//   node lfs/publish.js --yes           # жинхэнээсээ нийтэлнэ
//   node lfs/publish.js --yes --only ig
//   node lfs/publish.js --slug lfs-prep-sim-reel --yes
//
// Орчны хувьсагч (jarvis repo дээрх нэртэй ижил):
//   ACCESS_TOKEN_META      (эсвэл META_ACCESS_TOKEN)
//   FACEBOOK_PAGE_ID       (эсвэл FB_PAGE_ID)
//   INSTAGRAM_BUSINESS_ID  (эсвэл IG_USER_ID)
//
// HOSTING ХЭРЭГГҮЙ:
//   Зураг: Facebook CDN (published=false -> scontent.fbcdn.net) -> Instagram.
//   Видео: rupload.facebook.com руу шууд явуулна.
//   Хэрэв resumable upload бүтэхгүй бол GITHUB_TOKEN байгаа үед GitHub Release
//   дээр MP4-ийг ТҮР тавьж, нийтэлсний дараа release-ийг устгана.
// ---------------------------------------------------------------------------

import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

import {
  graph, metaConfig, pageToken, rupload, sleep, uploadPhotos, waitContainer, pickEnv,
} from '../src/meta.js';

const __dirname = path.dirname(url.fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

/* ------------------------------------------------------------- манифест -- */
function loadManifest(slugArg) {
  const outRoot = path.join(ROOT, 'output');
  if (!fs.existsSync(outRoot)) throw new Error('output/ хавтас байхгүй. Эхлээд рендер хий.');

  let slug = slugArg;
  if (!slug) {
    const dirs = fs
      .readdirSync(outRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(outRoot, d.name, 'manifest.json')))
      .map((d) => ({ name: d.name, t: fs.statSync(path.join(outRoot, d.name, 'manifest.json')).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    if (!dirs.length) throw new Error('output/ дотор пост олдсонгүй.');
    slug = dirs[0].name;
  }

  const dir = path.join(outRoot, slug);
  const mf = path.join(dir, 'manifest.json');
  if (!fs.existsSync(mf)) throw new Error(`manifest.json байхгүй: output/${slug}/`);
  return { dir, slug, manifest: JSON.parse(fs.readFileSync(mf, 'utf8')) };
}

function buildCaption(manifest) {
  const tags = (manifest.hashtags ?? []).join(' ');
  return [manifest.caption?.trim(), tags].filter(Boolean).join('\n\n').slice(0, 2190);
}

/** Өнөөдөр ижил эхний мөртэй пост аль хэдийн тавигдсан эсэх. */
const firstLine = (s) => String(s || '').split('\n')[0].trim();
const dayOf = (iso) => new Date(iso).toLocaleDateString('sv', { timeZone: 'Asia/Ulaanbaatar' });

async function igDuplicate(cfg, caption) {
  try {
    const d = await graph(cfg, 'GET', `${cfg.igUserId}/media`, {
      fields: 'id,caption,timestamp,permalink',
      limit: '10',
    });
    const today = dayOf(new Date().toISOString());
    return (d.data ?? []).find(
      (m) => dayOf(m.timestamp) === today && firstLine(m.caption) === firstLine(caption),
    );
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------- Carousel -- */
async function publishCarousel(cfg, dir, manifest, caption, only, token) {
  // IG-д нээлттэй хаяг хэрэгтэй тул зургийг эхлээд FB руу published=false-оор тавина
  console.log(`\nFacebook руу зураг байршуулж байна (${manifest.files.length})`);
  const uploads = await uploadPhotos(cfg, dir, manifest.files, token);

  const results = {};

  if (only !== 'fb') {
    console.log(`\nInstagram carousel (${uploads.length} зураг)`);
    const children = [];
    for (const [i, u] of uploads.entries()) {
      const r = await graph(cfg, 'POST', `${cfg.igUserId}/media`, {
        image_url: u.publicUrl,
        is_carousel_item: true,
      });
      console.log(`  [${i + 1}/${uploads.length}] item ${r.id}`);
      children.push(r.id);
    }
    const carousel = await graph(cfg, 'POST', `${cfg.igUserId}/media`, {
      media_type: 'CAROUSEL',
      children: children.join(','),
      caption,
    });
    console.log(`  container ${carousel.id}`);
    await waitContainer(cfg, carousel.id, { tries: 30, waitMs: 3000 });
    const pub = await graph(cfg, 'POST', `${cfg.igUserId}/media_publish`, { creation_id: carousel.id });
    console.log(`  НИЙТЛЭГДЛЭЭ: ${pub.id}`);
    results.instagram = pub.id;
  }

  if (only !== 'ig') {
    console.log(`\nFacebook Page пост (${uploads.length} зураг)`);
    const post = await graph(
      cfg, 'POST', `${cfg.pageId}/feed`,
      { message: caption, attached_media: uploads.map((u) => ({ media_fbid: u.fbid })) },
      token,
    );
    console.log(`  НИЙТЛЭГДЛЭЭ: ${post.id}`);
    results.facebook = post.id;
  }

  results.photos = uploads.map((u) => u.fbid);
  return results;
}

/* ----------------------------------------------------- GitHub Release fb -- */
/** Resumable бүтэхгүй үед MP4-г түр нийтийн хаягтай болгоно. */
async function githubTempAsset(file, tag) {
  const token = pickEnv('GITHUB_TOKEN', 'GH_TOKEN', 'SYSTEM_USE_TOKEN');
  const repo = pickEnv('GITHUB_REPOSITORY');
  if (!token || !repo) return null;

  const api = 'https://api.github.com';
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };

  const mk = await fetch(`${api}/repos/${repo}/releases`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ tag_name: tag, name: tag, draft: false, prerelease: true, body: 'Түр файл. Нийтэлсний дараа устгана.' }),
  });
  if (!mk.ok) return null;
  const release = await mk.json();

  const buf = fs.readFileSync(file);
  const up = await fetch(
    `https://uploads.github.com/repos/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(path.basename(file))}`,
    { method: 'POST', headers: { ...headers, 'Content-Type': 'video/mp4' }, body: buf },
  );
  if (!up.ok) return null;
  const asset = await up.json();

  return {
    url: asset.browser_download_url,
    async cleanup() {
      await fetch(`${api}/repos/${repo}/releases/${release.id}`, { method: 'DELETE', headers }).catch(() => {});
    },
  };
}

/* ----------------------------------------------------------------- Reel -- */
async function publishReel(cfg, dir, manifest, caption, only, token) {
  const file = path.join(dir, manifest.video ?? 'reel.mp4');
  if (!fs.existsSync(file)) throw new Error(`MP4 байхгүй: ${path.relative(ROOT, file)}`);
  const buf = fs.readFileSync(file);
  const results = {};
  let temp = null;

  if (only !== 'fb') {
    console.log('\nInstagram Reel');
    let containerId = null;
    try {
      const c = await graph(cfg, 'POST', `${cfg.igUserId}/media`, {
        media_type: 'REELS',
        upload_type: 'resumable',
        caption,
        share_to_feed: 'true',
      });
      await rupload(`${cfg.uploadBase}/ig-api-upload/${cfg.version}/${c.id}`, cfg.token, buf);
      containerId = c.id;
      console.log(`  resumable upload OK -> ${c.id}`);
    } catch (e) {
      console.warn(`  ! resumable бүтсэнгүй: ${String(e.message).slice(0, 160)}`);
      temp = await githubTempAsset(file, `tmp-reel-${manifest.slug}-${Date.now()}`);
      if (!temp) throw new Error('Resumable upload бүтсэнгүй, GitHub Release-ийн нөөц арга ч боломжгүй.');
      console.log(`  түр хаяг: ${temp.url}`);
      const c = await graph(cfg, 'POST', `${cfg.igUserId}/media`, {
        media_type: 'REELS',
        video_url: temp.url,
        caption,
        share_to_feed: 'true',
      });
      containerId = c.id;
    }

    await waitContainer(cfg, containerId, { tries: 40, waitMs: 10_000 });
    const pub = await graph(cfg, 'POST', `${cfg.igUserId}/media_publish`, { creation_id: containerId });
    console.log(`  НИЙТЛЭГДЛЭЭ: ${pub.id}`);
    results.instagram = pub.id;
  }

  if (only !== 'ig') {
    console.log('\nFacebook Page Reel');
    const start = await graph(cfg, 'POST', `${cfg.pageId}/video_reels`, { upload_phase: 'start' }, token);
    const videoId = start.video_id;
    await rupload(start.upload_url || `${cfg.uploadBase}/video-upload/${cfg.version}/${videoId}`, token, buf);
    await graph(
      cfg, 'POST', `${cfg.pageId}/video_reels`,
      { upload_phase: 'finish', video_id: videoId, video_state: 'PUBLISHED', description: caption },
      token,
    );

    for (let i = 0; i < 40; i++) {
      const s = await graph(cfg, 'GET', videoId, { fields: 'status' }, token).catch(() => ({}));
      const vs = s.status?.video_status;
      const ph = s.status?.publishing_phase?.status;
      if (vs === 'error' || ph === 'error') throw new Error(`FB видеоны алдаа: ${JSON.stringify(s.status).slice(0, 200)}`);
      if (vs === 'ready' && (ph === 'complete' || ph === undefined)) break;
      if (i % 3 === 0) console.log(`  ...${vs ?? 'processing'}`);
      await sleep(10_000);
    }
    console.log(`  НИЙТЛЭГДЛЭЭ: ${videoId}`);
    results.facebook = videoId;
  }

  if (temp) {
    await temp.cleanup();
    console.log('  түр GitHub Release устгалаа.');
  }
  return results;
}

/* ---------------------------------------------------------------- main --- */
async function main() {
  const argv = process.argv.slice(2);
  const get = (f) => {
    const i = argv.indexOf(f);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const live = argv.includes('--yes');
  const only = get('--only'); // 'ig' | 'fb'
  const force = argv.includes('--force');

  const cfg = metaConfig();
  const { dir, slug, manifest } = loadManifest(get('--slug'));
  const caption = buildCaption(manifest);
  const kind = manifest.kind ?? 'carousel';

  console.log(`Пост:   ${slug}  (output/${slug}/)`);
  console.log(`Төрөл:  ${kind}`);
  console.log(`Файл:   ${kind === 'reel' ? manifest.video : `${manifest.files.length} зураг`}`);
  console.log(`Зорилт: ${only === 'ig' ? 'Instagram' : only === 'fb' ? 'Facebook' : 'Instagram + Facebook'}`);
  console.log(`API:    ${cfg.version}`);
  console.log(`\nТайлбар (${caption.length} тэмдэгт):\n${caption}\n`);

  if (!live) {
    console.log('='.repeat(64));
    console.log('DRY RUN: юу ч нийтлээгүй, байршуулаагүй.');
    console.log('Жинхэнээсээ нийтлэхийн тулд --yes нэмнэ үү.');
    console.log('='.repeat(64));
    return;
  }

  const missing = [
    !cfg.token && 'ACCESS_TOKEN_META',
    !cfg.pageId && 'FACEBOOK_PAGE_ID',
    only !== 'fb' && !cfg.igUserId && 'INSTAGRAM_BUSINESS_ID',
  ].filter(Boolean);
  if (missing.length) throw new Error('Дутуу тохиргоо: ' + missing.join(', '));

  if (only !== 'fb' && !force) {
    const dup = await igDuplicate(cfg, caption);
    if (dup) {
      console.log(`Өнөөдөр ижил пост Instagram дээр аль хэдийн байна: ${dup.permalink ?? dup.id}`);
      console.log('Дахин нийтлэхийг хүсвэл --force нэмнэ үү.');
      return;
    }
  }

  const token = await pageToken(cfg);
  const results =
    kind === 'reel'
      ? await publishReel(cfg, dir, manifest, caption, only, token)
      : await publishCarousel(cfg, dir, manifest, caption, only, token);

  fs.writeFileSync(
    path.join(dir, 'published.json'),
    JSON.stringify({ ...results, kind, publishedAt: new Date().toISOString() }, null, 2),
  );
  console.log('\nДууслаа.');
}

main().catch((e) => {
  console.error('\nНийтлэх амжилтгүй:\n' + (e?.message ?? e));
  process.exit(1);
});
