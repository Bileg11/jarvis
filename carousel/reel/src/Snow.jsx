import React, { useMemo } from 'react';

/**
 * Унаж буй цас. Remotion нь кадрыг олон процессоор зэрэг зурдаг тул
 * Math.random() ашиглах БОЛОМЖГҮЙ — кадр бүрт өөр цас гарч, видео чичирнэ.
 * Иймд индексээс хамаарсан тогтмол (seeded) утга хэрэглэнэ: кадр хэдийг
 * зурсан ч ижил цас гарна.
 */
function seeded(i, salt) {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export default function Snow({
  t = 0,
  count = 120,
  width = 14,
  depth = 12,
  top = 9,
  color = '#FFFFFF',
  opacity = 0.9,
}) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        x: (seeded(i, 1) - 0.5) * width,
        z: (seeded(i, 2) - 0.5) * depth - 2,
        size: 0.05 + seeded(i, 3) * 0.075,
        fall: 0.55 + seeded(i, 4) * 0.95, // унах хурд
        phase: seeded(i, 5) * top, // эхлэх өндөр
        drift: 0.25 + seeded(i, 6) * 0.6, // хажуу тийш найгалт
      })),
    [count, width, depth, top],
  );

  return (
    <group>
      {flakes.map((f, i) => {
        // Дээрээс доош унаад, газарт хүрэхээр дахин дээрээс эхэлнэ.
        const y = top - ((t * f.fall + f.phase) % top);
        const x = f.x + Math.sin(t * f.drift + f.phase) * 0.4;
        return (
          <mesh key={i} position={[x, y, f.z]}>
            <boxGeometry args={[f.size, f.size, f.size]} />
            <meshBasicMaterial color={color} transparent opacity={opacity} />
          </mesh>
        );
      })}
    </group>
  );
}
