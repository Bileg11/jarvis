import { esc, multiline } from '../../src/text.js';
import { brandBar, seriesTag, pageNo } from './_parts.js';

/**
 * REVIEW: ЗӨВХӨН reviews.js дээрх, зөвшөөрөл авсан бодит сэтгэгдэл.
 * Өгөгдөл байхгүй бол lfs/render.js энэ слайдыг огт үүсгэхгүй.
 * slide = { type:'lfs_review', name, rating, date, text, pkgName }
 */
export default function review(slide, ctx) {
  const rating = Math.max(1, Math.min(5, Number(slide.rating) || 5));
  const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
  const meta = [slide.pkgName, slide.date].filter(Boolean).join(' · ');

  return `
<div class="slide review">
  ${seriesTag(slide.series ?? 'ҮЙЛЧЛҮҮЛЭГЧИЙН СЭТГЭГДЭЛ')}
  <div class="quote">
    <div class="stars">${stars}</div>
    <div class="text" data-autofit="40" data-autofit-min="26">${multiline(slide.text ?? '')}</div>
    <div class="who">${esc(slide.name ?? '')}</div>
    ${meta ? `<div class="meta">${esc(meta)}</div>` : ''}
  </div>
  ${brandBar(slide, ctx)}
  ${pageNo(ctx)}
</div>`;
}
