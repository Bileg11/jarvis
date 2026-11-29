import { hl, esc, multiline } from '../../src/text.js';
import { brandBar, seriesTag, pageNo } from './_parts.js';

/**
 * CHECKLIST: алтан тэмдэгтэй "хийх зүйлс" жагсаалт.
 * slide = { type:'lfs_checklist', series, title, items:[{ text }] }
 */
export default function checklist(slide, ctx) {
  const items = (slide.items ?? [])
    .map((it) => {
      const text = typeof it === 'string' ? it : (it.text ?? '');
      return `
      <div class="s-item">
        <div class="s-tick">&#10003;</div>
        <div class="s-body">
          <div class="s-text" data-autofit="35" data-autofit-min="22" data-autofit-group="check">${multiline(text)}</div>
        </div>
      </div>`;
    })
    .join('');

  return `
<div class="slide checklist">
  <div class="head">
    ${seriesTag(slide.series)}
    <h2 data-autofit="74" data-autofit-min="42">${hl(slide.title ?? '')}</h2>
    <div class="rule"></div>
  </div>
  <div class="s-list">${items}</div>
  ${brandBar(slide, ctx)}
  ${pageNo(ctx)}
</div>`;
}
