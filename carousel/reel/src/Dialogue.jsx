import React from 'react';
import {
  AbsoluteFill, Audio, Img, Sequence, interpolate, spring,
  staticFile, useCurrentFrame, useVideoConfig,
} from 'remotion';
import { ThreeCanvas } from '@remotion/three';

import Airport from './scenes/Airport.jsx';
import City from './scenes/City.jsx';
import Room from './scenes/Room.jsx';
import Winter from './scenes/Winter.jsx';
import Festive from './scenes/Festive.jsx';
import { VoxelPerson, Suitcase } from './Characters.jsx';
import Subtitles, { SPEAKER } from './Subtitles.jsx';
import Hud from './Hud.jsx';
import { buildTimeline, OUTRO_SECONDS } from './timeline.js';
import { noEmDash } from './text.js';

const SCENES = { airport: Airport, city: City, room: Room, winter: Winter, festive: Festive };

// Чемодан зөвхөн "дотор/буудал" маягийн дүр зурагт л утгатай.
const SCENES_WITH_SUITCASE = new Set(['airport', 'room']);

/* ------------------------------------------------------------ 3D хэсэг -- */
function Stage({ scene, t, look, punch }) {
  const Scene = SCENES[scene] ?? Airport;

  // Ярьж байгаа дүр рүү камер бага зэрэг эргэнэ (shot reverse shot мэдрэмж).
  // Камерыг хөдөлгөхийн оронд бүх дүр зургийг эсрэг тийш нь гүйлгэнэ.
  const sway = Math.sin(t * 0.35) * 0.06;

  // Камерын амьд хөдөлгөөн:
  //  drift — маш удаан урагш-хойш "амьсгал"
  //  rise  — бараг мэдэгдэхгүй дээш-доош хөвөлт
  //  punch — шинэ мөр эхлэхэд богино хором ойртоод тайвширна
  const drift = Math.sin(t * 0.13) * 0.22;
  const rise = Math.sin(t * 0.21) * 0.05;

  return (
    <group
      position={[-look * 0.18, rise, drift + punch * 0.42]}
      rotation={[0, -look * 0.04 + sway * 0.16, 0]}
    >
      {/* Гэрэлтүүлэг: сүүдэр харагдахын тулд ambient-ыг багасгаж, нэг хүчтэй
          түлхүүр гэрлээр сүүдэр тусгана. */}
      <ambientLight intensity={0.95} />
      <hemisphereLight args={['#BFD2FF', '#2A1E3A', 0.55]} />
      <directionalLight
        castShadow
        position={[4.5, 8, 5]}
        intensity={2.4}
        color="#FFF6E2"
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={0.5}
        shadow-camera-far={34}
        shadow-bias={-0.0016}
        shadow-normalBias={0.02}
      />
      {/* дүүргэгч: хүйтэн, сүүдрийг хэт хар болгохгүй */}
      <directionalLight position={[-5, 3, -4]} intensity={0.7} color="#8FA6FF" />
      {/* араас нь контур гэрэл: дүрүүдийг дэвсгэрээс салгана */}
      <directionalLight position={[0, 3.4, -7]} intensity={1.15} color="#9FB6FF" />
      <pointLight position={[0, 2.2, 3.2]} intensity={24} distance={16} color="#D4A640" />

      <Scene t={t} />

      <VoxelPerson x={-0.95} z={0.2} rotY={0.42} color="#F4F6FF" skin="#E8C6A0" speaking={look < 0} t={t} />
      <VoxelPerson x={0.95} z={0.2} rotY={-0.42} color="#D4A640" skin="#D9AE83" speaking={look > 0} t={t} />
      {SCENES_WITH_SUITCASE.has(scene) && <Suitcase position={[-0.05, 0, 1.5]} />}
    </group>
  );
}

/* --------------------------------------------------------------- outro -- */
function Outro({ localFrame, outro, brand }) {
  const { fps } = useVideoConfig();
  const inAnim = spring({ frame: localFrame, fps, config: { damping: 200 } });
  const fade = interpolate(localFrame, [0, 12], [0, 1], { extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(180deg, rgba(14,42,120,.94) 0%, rgba(8,26,77,.99) 100%)',
        opacity: fade,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 40,
        fontFamily: 'Montserrat, Arial, "Noto Sans", "DejaVu Sans", sans-serif',
        textAlign: 'center',
        padding: '0 90px',
      }}
    >
      <Img
        src={staticFile('lfs-logo.png')}
        style={{ width: 300, height: 300, objectFit: 'contain', transform: `scale(${0.86 + inAnim * 0.14})` }}
      />
      <div style={{ fontSize: 76, fontWeight: 900, color: '#FAF7F0', lineHeight: 1.12 }}>
        {noEmDash(outro?.title ?? 'Шанхайд хэрэгтэй бүхэн НЭГ ДОР')}
      </div>
      <div
        style={{
          marginTop: 10,
          padding: '22px 52px',
          borderRadius: 999,
          background: '#D4A640',
          color: '#081A4D',
          fontSize: 44,
          fontWeight: 900,
          letterSpacing: '0.03em',
        }}
      >
        {noEmDash(outro?.sub ?? brand ?? 'lfsshanghai.com')}
      </div>
    </AbsoluteFill>
  );
}

/* ---------------------------------------------------------------- гол --- */
export default function Dialogue({
  scene = 'airport',
  hud = '',
  lines = [],
  outro = null,
  brand = 'lfsshanghai.com',
  // muted: кадрыг PNG дараалал болгон зурах үед дууг хасна. Хуучин macOS дээр
  // Remotion-ийн ffmpeg аудио файл уншиж чаддаггүй тул дууг дараа нь системийн
  // ffmpeg-ээр холино (reel/scripts/render.js, --png-seq).
  muted = false,
}) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  const tl = buildTimeline(lines, fps);
  // Мөрүүдэд хоолойн файл хавсрагдсан эсэх (make-voice.js ажилласан бол).
  const hasVoice = lines.some((l) => l?.audio);
  const dialogueEnd = tl.length ? tl[tl.length - 1].end : 0;
  const idx = tl.findIndex((l) => frame >= l.start && frame < l.end);
  const current = idx >= 0 ? tl[idx] : null;
  const t = frame / fps;

  // look: -1 зүүн дүр ярьж байна, +1 баруун дүр. Зөөлөн шилжинэ.
  const target = current ? (current.who === 'A' ? -1 : 1) : 0;
  const since = current ? frame - current.start : 0;
  const ease = spring({ frame: since, fps, config: { damping: 200, stiffness: 60, mass: 1.2 } });
  const prev = idx > 0 ? (tl[idx - 1].who === 'A' ? -1 : 1) : target;
  const look = prev + (target - prev) * ease;

  // Шинэ мөр эхлэхэд камер богино хором ойртоод тайвширна. Энэ нь ярианд
  // хэмнэл өгч, статик мэдрэмжийг арилгана.
  const punch = current ? Math.exp(-since / (0.42 * fps)) : 0;

  const outroStart = dialogueEnd;

  return (
    <AbsoluteFill style={{ backgroundColor: '#081A4D' }}>
      <ThreeCanvas
        linear
        shadows
        width={width}
        height={height}
        camera={{ position: [0, 1.5, 8.0], fov: 47 }}
        style={{ backgroundColor: '#081A4D' }}
      >
        <Stage scene={scene} t={t} look={look} punch={punch} />
      </ThreeCanvas>

      {/* доод тал руу бараан шилжилт: хадмал уншигдахад тусална */}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(8,26,77,.45) 0%, rgba(8,26,77,0) 26%, rgba(8,26,77,0) 52%, rgba(8,26,77,.72) 88%, rgba(8,26,77,.92) 100%)',
          pointerEvents: 'none',
        }}
      />

      {frame < outroStart && <Hud label={hud} index={Math.max(1, idx + 1)} total={tl.length} />}

      {current && <Subtitles who={current.who} text={current.text} localFrame={frame - current.start} />}

      <Sequence from={outroStart} durationInFrames={Math.round(OUTRO_SECONDS * fps)}>
        <Outro localFrame={frame - outroStart} outro={outro} brand={brand} />
      </Sequence>

      {/* ---- Дуу: зөвхөн хөгжим ба эффект. Хүний дуу хоолой ОГТ байхгүй. ---- */}
      {!muted && (
        <>
          <Audio src={staticFile('audio/bed.wav')} volume={hasVoice ? 0.3 : 0.55} />

          {/* Монгол хоолой: мөр бүрийн эхэнд тухайн мөрийн файл эхэлнэ.
              Файлыг reel/scripts/make-voice.js үүсгэж, мөрийн dur-ыг дууны
              яг урттай тааруулсан байдаг. */}
          {hasVoice &&
            tl.map((l, i) =>
              lines[i]?.audio ? (
                <Sequence key={`voice-${i}`} from={l.start} durationInFrames={l.end - l.start}>
                  <Audio src={staticFile(lines[i].audio)} volume={1} />
                </Sequence>
              ) : null,
            )}

          {tl.map((l, i) => (
            <Sequence key={i} from={l.start} durationInFrames={Math.round(0.2 * fps)}>
              <Audio src={staticFile('audio/pop.wav')} volume={hasVoice ? 0.22 : 0.5} />
            </Sequence>
          ))}
          <Sequence from={Math.max(0, outroStart - 4)} durationInFrames={Math.round(0.7 * fps)}>
            <Audio src={staticFile('audio/whoosh.wav')} volume={0.6} />
          </Sequence>
        </>
      )}
    </AbsoluteFill>
  );
}

export { SPEAKER };
