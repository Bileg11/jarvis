import { hl, esc, multiline } from '../../src/text.js';
import { brandBar, seriesTag } from './_parts.js';

/**
 * COVER: арын зураг + navy scrim + том гарчиг + алтан CTA товч.
 * slide = { type:'lfs_cover', bg, series, title, sub, cta }
 * Гарчигт {{гол үг}} бичвэл алтан өнгөөр тодорно.
 */
export default function cover(slide, ctx) {
  const bg = slide.bg
    ? `<img class="bg" src="${esc(slide.bg)}" alt="">`
    : '';
  const sub = slide.sub ? `<div class="sub">${multiline(slide.sub)}</div>` : '';
  const cta = slide.cta === null ? '' :
    `<div class="cta">${esc(slide.cta ?? 'ЦААШ ГҮЙЛГЭЭРЭЙ')}</div>`;

  return `
<div class="slide cover">
  ${bg}
  <div class="scrim"></div>
  <div class="edge"></div>
  <div class="inner">
    ${seriesTag(slide.series)}
    <h1 data-autofit="108" data-autofit-min="58">${hl(slide.title ?? '')}</h1>
    ${sub}
    ${cta}
  </div>
  ${brandBar(slide, ctx)}
</div>`;
}
