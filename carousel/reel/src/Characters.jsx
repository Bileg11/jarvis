import React from 'react';

/**
 * Хөнгөн voxel дүр. Зөвхөн box-оос бүтсэн тул 2015 оны машин дээр ч хөнгөн,
 * гаднаас 3D модел татах шаардлагагүй.
 *
 * props: x, color (хувцас), skin, rotY, speaking (ярьж байгаа эсэх), t (секунд),
 *        laugh (0..1 инээх хэмжээ: post файлын мөрт "laugh": true гэвэл 1 болно)
 */
export function VoxelPerson({
  x = 0, z = 0, color = '#FAF7F0', skin = '#E8C6A0', rotY = 0,
  speaking = false, t = 0, laugh = 0,
}) {
  // ИНЭЭД. Хоёр хэмнэлийг хольж "ха-ха-ха" гэсэн тасалдсан мэдрэмж гаргана:
  //   bob   — бие доош-дээш хөөрөх
  //   quake — толгой хурдан чичрэх
  // laugh = 0 бол доорх бүх нэмэлт 0 болж, өмнөх зан чанар хөдөлгөөнгүй хэвээр.
  const bob = laugh * Math.abs(Math.sin(t * 7.4 + x)) * 0.11;
  const quake = laugh * Math.sin(t * 15.5 + x * 2) * 0.1;

  // Ярьж байгаа дүр илүү хөдөлгөөнтэй: толгой бага зэрэг дохиж, бие нь амьсгалж байна.
  // Инээх үед толгой хойшоо цоxиод чичирнэ.
  const nod =
    (speaking ? Math.sin(t * 9.5) * 0.045 : Math.sin(t * 1.8) * 0.012) -
    laugh * 0.26 +
    quake;
  const breathe = 1 + Math.sin(t * 2.2 + x) * 0.012 + laugh * Math.sin(t * 7.4 + x) * 0.03;
  const lean = (speaking ? 0.06 : 0) + laugh * 0.14;

  // Гарын дохио: ярьж байгаа дүр гараа даллана, сонсож байгаа нь бараг хөдөлгөөнгүй.
  // Хоёр гар өөр хэмнэлтэй (жаахан фазын зөрүүтэй) тул механик харагдахгүй.
  // Инээх үед хоёулаа гараа өргөөд цохино.
  const armL =
    (speaking ? Math.sin(t * 3.0 + x) * 0.19 : Math.sin(t * 1.1 + x) * 0.04) -
    laugh * (0.85 + Math.sin(t * 7.4 + x) * 0.3);
  const armR =
    (speaking ? Math.sin(t * 3.0 + x + 1.3) * 0.16 : Math.sin(t * 1.1 + x + 0.7) * 0.03) -
    laugh * (0.8 + Math.sin(t * 7.4 + x + 0.9) * 0.3);

  const box = (w, h, d, pos, col) => (
    <mesh position={pos} castShadow receiveShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial color={col} flatShading roughness={0.85} metalness={0.05} />
    </mesh>
  );

  /** Мөрнөөс унжсан гар: мөрөн дээрээ эргэнэ. */
  const arm = (side, swing) => (
    <group position={[side * 0.34, 1.17, 0]} rotation={[swing, 0, side * 0.05]}>
      {box(0.14, 0.5, 0.16, [0, -0.25, 0], color)}
      {box(0.14, 0.13, 0.16, [0, -0.54, 0], skin)}
    </group>
  );

  return (
    <group position={[x, bob, z]} rotation={[0, rotY, 0]}>
      {/* Ярьж байгаа дүрийн хөл дор алтан цагираг: хэн ярьж байгааг нүдээр ялгана */}
      {speaking && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.42, 0.56, 24]} />
          <meshBasicMaterial color="#D4A640" transparent opacity={0.55} />
        </mesh>
      )}

      <group position={[0, 0, 0]} rotation={[lean, 0, 0]} scale={[1, breathe, 1]}>
        {/* хөл */}
        {box(0.17, 0.58, 0.19, [-0.12, 0.29, 0], '#14215A')}
        {box(0.17, 0.58, 0.19, [0.12, 0.29, 0], '#14215A')}
        {/* бие */}
        {box(0.52, 0.64, 0.3, [0, 0.9, 0], color)}
        {/* гар: ярихад даллана */}
        {arm(-1, armL)}
        {arm(1, armR)}
        {/* хүзүү, толгой */}
        {box(0.16, 0.1, 0.16, [0, 1.27, 0], skin)}
        <group position={[0, 1.52, 0]} rotation={[nod, 0, 0]}>
          {box(0.42, 0.42, 0.38, [0, 0, 0], skin)}
          {/* үс */}
          {box(0.45, 0.14, 0.41, [0, 0.22, 0], '#17171C')}
          {/* нүд: инээх үед анилаа гэдгийг нарийн зураас болгож үзүүлнэ */}
          {box(0.06, laugh > 0.5 ? 0.02 : 0.06, 0.02, [-0.1, 0.02, 0.2], '#17171C')}
          {box(0.06, laugh > 0.5 ? 0.02 : 0.06, 0.02, [0.1, 0.02, 0.2], '#17171C')}
          {/* ам: ярьж байх үед нээгдэнэ, инээх үед анганы хамгийн том болно */}
          <mesh position={[0, -0.11, 0.2]}>
            <boxGeometry
              args={[
                0.12 + laugh * 0.09,
                laugh > 0
                  ? 0.06 + laugh * (0.06 + Math.abs(Math.sin(t * 7.4 + x)) * 0.09)
                  : speaking
                    ? 0.03 + Math.abs(Math.sin(t * 13)) * 0.045
                    : 0.02,
                0.02,
              ]}
            />
            <meshStandardMaterial color="#5A2B2B" flatShading />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** Чемодан: нисэх буудал, өрөөний дүр зурагт хэрэглэнэ. */
export function Suitcase({ position = [0, 0, 0], color = '#D4A640' }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.26, 0]}>
        <boxGeometry args={[0.42, 0.52, 0.2]} />
        <meshStandardMaterial color={color} flatShading roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.62, 0]}>
        <boxGeometry args={[0.04, 0.2, 0.04]} />
        <meshStandardMaterial color="#2A2F45" flatShading />
      </mesh>
    </group>
  );
}
