import { esc, multiline } from '../../src/text.js';
import { brandBar, seriesTag, pageNo } from './_parts.js';

/**
 * PACKAGE: багцын карт. БҮХ талбар packages.js-ээс автоматаар бөглөгдөнө,
 * Gemini энэ слайдын текстийг бичихгүй (зөвхөн аль багцыг сонгохыг хэлнэ).
 * slide = { type:'lfs_package', name, badge, price, per, duration,
 *           keys:[...], allIn, notIncluded, testCount }
 */
export default function pkg(slide, ctx) {
  const badge = slide.badge ? `<div class="badge">${esc(slide.badge)}</div>` : '';
  const dur = slide.duration ? `<div class="dur">${esc(slide.duration)}</div>` : '';

  const keys = (slide.keys ?? [])
    .map(
      (k) =>
        `<div class="key" data-autofit="34" data-autofit-min="23" data-autofit-group="pkg-key"><span class="dot"></span><span>${multiline(k)}</span></div>`,
    )
    .join('');

  const allIn = slide.allIn
    ? `<div class="allin" data-autofit="32" data-autofit-min="22">${multiline(slide.allIn)}</div>`
    : '';
  const notIn = slide.notIncluded
    ? `<div class="notin" data-autofit="30" data-autofit-min="20">${multiline(slide.notIncluded)}</div>`
    : '';

  return `
<div class="slide pkg">
  ${seriesTag(slide.series ?? 'БАГЦ')}
  ${badge}
  <div class="name" data-autofit="72" data-autofit-min="44">${esc(slide.name ?? '')}</div>
  <div class="price-row">
    <div class="price">${esc(slide.price ?? '')}</div>
    <div class="per">/ ${esc(slide.per ?? 'хүн')}</div>
  </div>
  ${dur}
  <div class="keys">${keys}</div>
  ${allIn}
  ${notIn}
  ${brandBar(slide, ctx)}
  ${pageNo(ctx)}
</div>`;
}
