import { hl, esc, multiline } from '../../src/text.js';
import { brandBar, seriesTag, pageNo } from './_parts.js';

/**
 * TIPS: алтан дугаартай зөвлөгөөний жагсаалт.
 * slide = { type:'lfs_tips', series, title, items:[{ n, title, text }] }
 * 3-5 item байх нь зурагт хамгийн сайн таардаг.
 */
export default function tips(slide, ctx) {
  const items = (slide.items ?? [])
    .map((it, i) => {
      const num = String(it.n ?? i + 1).padStart(2, '0');
      const title = it.title
        ? `<div class="s-title" data-autofit="42" data-autofit-min="28" data-autofit-group="tip-title">${hl(it.title)}</div>`
        : '';
      const text = it.text
        ? `<div class="s-text" data-autofit="33" data-autofit-min="21" data-autofit-group="tip-text">${multiline(it.text)}</div>`
        : '';
      return `
      <div class="s-item">
        <div class="s-num">${esc(num)}</div>
        <div class="s-body">${title}${text}</div>
      </div>`;
    })
    .join('');

  return `
<div class="slide tips">
  <div class="head">
    ${seriesTag(slide.series)}
    <h2 data-autofit="76" data-autofit-min="44">${hl(slide.title ?? '')}</h2>
    <div class="rule"></div>
  </div>
  <div class="s-list">${items}</div>
  ${brandBar(slide, ctx)}
  ${pageNo(ctx)}
</div>`;
}
