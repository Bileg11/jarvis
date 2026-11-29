import React from 'react';
import { noEmDash } from './text.js';

/** Дээд талын HUD: цувралын нэр + ярианы тоолуур. */
export default function Hud({ label = '', index = 0, total = 0 }) {
  return (
    <div
      style={{
        position: 'absolute',
        top: 110,
        left: 60,
        right: 60,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        fontFamily: 'Montserrat, Arial, "Noto Sans", "DejaVu Sans", sans-serif',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: '14px 26px',
          borderRadius: 999,
          background: 'rgba(8,26,77,.78)',
          border: '2px solid rgba(212,166,64,.55)',
          color: '#F2D58A',
          fontSize: 28,
          fontWeight: 800,
          letterSpacing: '0.14em',
        }}
      >
        <span style={{ width: 38, height: 4, background: '#D4A640', borderRadius: 3 }} />
        {noEmDash(label).toUpperCase()}
      </div>

      <div
        style={{
          padding: '14px 24px',
          borderRadius: 16,
          background: 'rgba(8,26,77,.78)',
          border: '2px solid rgba(212,166,64,.35)',
          color: '#FAF7F0',
          fontSize: 30,
          fontWeight: 900,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {String(index).padStart(2, '0')}/{String(total).padStart(2, '0')}
      </div>
    </div>
  );
}
