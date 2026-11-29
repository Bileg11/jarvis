import React from 'react';
import { Composition } from 'remotion';
import Dialogue from './Dialogue.jsx';
import { FPS, WIDTH, HEIGHT, MAX_FRAMES } from './config.js';

// Композицийн урт нь дээд хязгаар (30 сек). Бодит уртыг scripts/render.js нь
// --frames=0-N гэж дамжуулж тогтооно. Ингэснээр Remotion-ийн ямар ч 4.x
// хувилбар дээр ажиллана.
export { FPS, WIDTH, HEIGHT, MAX_FRAMES };

const DEFAULT = {
  scene: 'airport',
  hud: 'ШАНХАЙД БЭЛДЭХ',
  brand: 'lfsshanghai.com',
  lines: [
    { who: 'A', text: 'Шанхай явах гэж байна. Юу бэлдэх вэ?', dur: 2.6 },
    { who: 'B', text: 'Монголд байхдаа л аппуудаа суулгачих.', dur: 2.8 },
  ],
  outro: { title: 'Шанхайд хэрэгтэй бүхэн НЭГ ДОР', sub: 'lfsshanghai.com' },
};

export const RemotionRoot = () => (
  <Composition
    id="LfsDialogue"
    component={Dialogue}
    durationInFrames={MAX_FRAMES}
    fps={FPS}
    width={WIDTH}
    height={HEIGHT}
    defaultProps={DEFAULT}
  />
);
