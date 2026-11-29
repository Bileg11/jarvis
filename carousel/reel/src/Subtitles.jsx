import React from 'react';
import { spring, useVideoConfig } from 'remotion';
import { noEmDash } from './text.js';

// Дүр бүр өөрийн өнгөтэй. Хэн ярьж байгааг дуугүй үзэж байгаа хүн ч ойлгоно.
export const SPEAKER = {
  A: { color: '#FFFFFF', label: 'А' },
  B: { color: '#F5D547', label: 'Б' },
};

/**
 * Том, тод Монгол хадмал. Бүх текст noEmDash()-ээр дамжина.
 * props: who, text, localFrame (энэ мөр эхэлснээс хойшхи кадр)
 */
export default function Subtitles({ who = 'A', text = '', localFrame = 0 }) {
  const { fps } = useVideoConfig();
  const sp = SPEAKER[who] ?? SPEAKER.A;
  const clean = noEmDash(text);

  const pop = spring({ frame: localFrame, fps, config: { damping: 160, stiffness: 220, mass: 0.6 } });
  const y = (1 - pop) * 34;

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 430,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 22,
        padding: '0 70px',
        transform: `translateY(${y}px)`,
        opacity: pop,
      }}
    >
      <div
        style={{
          width: 74,
          height: 74,
          borderRadius: '50%',
          background: sp.color,
          color: '#0E2A78',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 42,
          fontWeight: 900,
          boxShadow: '0 10px 40px rgba(0,0,0,.55)',
        }}
      >
        {sp.label}
      </div>

      <div
        style={{
          maxWidth: 900,
          textAlign: 'center',
          fontFamily: 'Montserrat, Arial, "Noto Sans", "DejaVu Sans", sans-serif',
          fontWeight: 900,
          fontSize: clean.length > 46 ? 62 : 72,
          lineHeight: 1.22,
          color: sp.color,
          letterSpacing: '-0.01em',
          // Ямар ч дэвсгэр дээр уншигдахын тулд хар контур + сүүдэр
          WebkitTextStroke: '9px rgba(6,12,38,.92)',
          paintOrder: 'stroke fill',
          textShadow: '0 10px 36px rgba(0,0,0,.75)',
        }}
      >
        {clean}
      </div>
    </div>
  );
}
