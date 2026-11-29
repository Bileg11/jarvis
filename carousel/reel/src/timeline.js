// Ярианы мөрүүдийг кадрын цагийн хуваарь болгоно.

export const OUTRO_SECONDS = 3;

/** @returns {{start:number,end:number,who:string,text:string}[]} */
export function buildTimeline(lines, fps) {
  let f = 0;
  return (lines ?? []).map((l) => {
    const dur = Math.max(1, Math.round((Number(l.dur) || 2.5) * fps));
    const item = { start: f, end: f + dur, who: l.who === 'B' ? 'B' : 'A', text: l.text ?? '' };
    f += dur;
    return item;
  });
}

/** Ярианы нийт кадр (outro ОРООГҮЙ). */
export function dialogueFrames(lines, fps) {
  const tl = buildTimeline(lines, fps);
  return tl.length ? tl[tl.length - 1].end : 0;
}

/** Видеоны нийт кадр (outro НЭМСЭН). */
export function totalFrames(lines, fps) {
  return dialogueFrames(lines, fps) + Math.round(OUTRO_SECONDS * fps);
}
