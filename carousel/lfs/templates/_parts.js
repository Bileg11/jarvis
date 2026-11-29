import { esc } from '../../src/text.js';

/** Доод мөр: lfsshanghai.com (зүүн) + лого (баруун). Брэндийн дүрэм. */
export function brandBar(slide, ctx) {
  const site = ctx.brand || 'lfsshanghai.com';
  const logo = slide.logo
    ? `<img class="logo" src="${esc(slide.logo)}" alt="">`
    : '<span></span>';
  return `<div class="brand"><span class="site">${esc(site)}</span>${logo}</div>`;
}

/** Дээд талын цувралын шошго: "ШАНХАЙД БЭЛДЭХ" гэх мэт. */
export function seriesTag(text) {
  if (!text) return '';
  return `<div class="series"><span class="bar"></span>${esc(text)}</div>`;
}

export function pageNo(ctx) {
  return `<div class="pageno">${ctx.index}/${ctx.total}</div>`;
}
