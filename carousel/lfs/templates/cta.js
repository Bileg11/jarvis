import { esc, multiline } from '../../src/text.js';

/**
 * CTA: сүүлийн слайд. Лого дундаа, уриа, "1 гээд коммент бич" заавар.
 * slide = { type:'lfs_cta', slogan, say, site, logo }
 */
export default function cta(slide, ctx) {
  const slogan = slide.slogan ?? 'Шанхайд хэрэгтэй бүхэн НЭГ ДОР';
  const say = slide.say ?? 'Дэлгэрэнгүй мэдээлэл авахыг хүсвэл "1" гээд коммент бичээрэй';
  const site = slide.site ?? ctx.brand ?? 'lfsshanghai.com';
  const logo = slide.logo ? `<img class="logo-big" src="${esc(slide.logo)}" alt="">` : '';

  return `
<div class="slide cta-slide">
  <div class="glow"></div>
  ${logo}
  <div class="slogan" data-autofit="66" data-autofit-min="40">${multiline(slogan)}</div>
  <div class="say" data-autofit="38" data-autofit-min="26">${multiline(say)}</div>
  <div class="site-big">${esc(site)}</div>
</div>`;
}
