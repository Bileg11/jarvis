import React from 'react';
import Snow from '../Snow.jsx';

const GOLD = '#D4A640';
const WARM = '#F2D58A';

/**
 * Монгол гэр: цилиндр бие + конус дээвэр + дулаан гэрэлтэй хаалга.
 * Камер [0, 1.5, 8]-аас хардаг тул хэт хажуу тийш тавьбал хүрээнээс гарна.
 */
function Ger({ position = [0, 0, 0] }) {
  return (
    <group position={position}>
      {/* бие */}
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.0, 1.05, 1.0, 12]} />
        <meshStandardMaterial color="#EDEAE2" flatShading roughness={0.95} />
      </mesh>
      {/* дээвэр */}
      <mesh position={[0, 1.28, 0]} castShadow>
        <coneGeometry args={[1.12, 0.62, 12]} />
        <meshStandardMaterial color="#DAD4C6" flatShading roughness={0.95} />
      </mesh>
      {/* тооно */}
      <mesh position={[0, 1.6, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 0.12, 8]} />
        <meshBasicMaterial color={GOLD} />
      </mesh>
      {/* хаалга: дотроос дулаан гэрэл цацарна */}
      <mesh position={[0, 0.36, 1.02]}>
        <boxGeometry args={[0.42, 0.72, 0.06]} />
        <meshBasicMaterial color={WARM} />
      </mesh>
      <mesh position={[0, 0.36, 1.06]}>
        <boxGeometry args={[0.5, 0.8, 0.03]} />
        <meshBasicMaterial color={GOLD} />
      </mesh>
      <pointLight position={[0, 0.7, 1.8]} intensity={9} distance={5} color={WARM} />
    </group>
  );
}

/** Voxel гацуур: доошоо өргөссөн хайрцгуудын давхарга. */
function Pine({ position = [0, 0, 0], h = 1.8, color = '#215C46' }) {
  const layers = 4;
  return (
    <group position={position}>
      <mesh position={[0, 0.12, 0]} castShadow>
        <boxGeometry args={[0.12, 0.24, 0.12]} />
        <meshStandardMaterial color="#3B2A1E" flatShading />
      </mesh>
      {Array.from({ length: layers }, (_, i) => {
        const k = i / layers;
        const w = 0.9 * (1 - k * 0.68) * (h / 1.8);
        const y = 0.24 + (h * 0.78 * i) / layers;
        return (
          <mesh key={i} position={[0, y + 0.16, 0]} castShadow>
            <boxGeometry args={[w, (h * 0.78) / layers + 0.1, w]} />
            <meshStandardMaterial color={color} flatShading roughness={0.95} />
          </mesh>
        );
      })}
      {/* цасан бүрхүүл */}
      <mesh position={[0, 0.24 + h * 0.78 + 0.18, 0]}>
        <boxGeometry args={[0.2, 0.1, 0.2]} />
        <meshStandardMaterial color="#F4F7FF" flatShading />
      </mesh>
    </group>
  );
}

/** Шинэ жилийн гацуур: анивчдаг өнгөт гэрэл, оройд нь алтан од. */
function NewYearTree({ position = [0, 0, 0], t = 0 }) {
  const layers = 5;
  const bulbs = [];
  let key = 0;
  for (let i = 0; i < layers; i++) {
    const k = i / layers;
    const w = 1.5 * (1 - k * 0.7);
    const y = 0.4 + i * 0.54;
    const per = 5 - i;
    for (let j = 0; j < per; j++) {
      const a = (j / per) * Math.PI * 2 + i * 0.8;
      // Анивчилт: гэрэл бүр өөр хэмнэлтэй
      const blink = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.4 + key * 1.7));
      const palette = ['#F2D58A', '#D4564A', '#6FD4C8', '#D4A640'];
      // Модны давхарга нь ДӨРВӨЛЖИН хайрцаг. Гэрлийг тойрог дагуу тавибал
      // булангийн зүгт хайрцаг дотор орж, харагдахаа болино. Иймд дөрвөлжний
      // гадаргуу дээр яг тулгаж байрлуулна.
      const c = Math.cos(a);
      const s = Math.sin(a);
      const reach = (w / 2 + 0.045) / Math.max(Math.abs(c), Math.abs(s));
      bulbs.push(
        <mesh key={key} position={[c * reach, y + 0.2, s * reach]}>
          <boxGeometry args={[0.12, 0.12, 0.12]} />
          <meshBasicMaterial
            color={palette[key % palette.length]}
            transparent
            opacity={blink}
          />
        </mesh>,
      );
      key++;
    }
  }

  return (
    <group position={position}>
      {/* их бие */}
      <mesh position={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.22, 0.4, 0.22]} />
        <meshStandardMaterial color="#3B2A1E" flatShading />
      </mesh>
      {Array.from({ length: layers }, (_, i) => {
        const k = i / layers;
        const w = 1.5 * (1 - k * 0.7);
        return (
          <mesh key={i} position={[0, 0.6 + i * 0.54, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 0.58, w]} />
            <meshStandardMaterial color="#14503C" flatShading roughness={0.9} />
          </mesh>
        );
      })}
      {bulbs}
      {/* алтан од */}
      <group position={[0, 0.6 + layers * 0.54 - 0.04, 0]} rotation={[0, t * 0.9, 0]}>
        <mesh>
          <octahedronGeometry args={[0.26, 0]} />
          <meshBasicMaterial color={GOLD} />
        </mesh>
      </group>
      {/* модны доорх дулаан гэрэл */}
      <pointLight position={[0, 1.4, 1.2]} intensity={10} distance={6} color={WARM} />
    </group>
  );
}

/** Бэлгийн хайрцаг. */
function Gift({ position = [0, 0, 0], color = '#D4564A', size = 0.3 }) {
  return (
    <group position={position}>
      <mesh position={[0, size / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[size, size, size]} />
        <meshStandardMaterial color={color} flatShading roughness={0.8} />
      </mesh>
      <mesh position={[0, size / 2, 0]}>
        <boxGeometry args={[size * 0.18, size * 1.02, size * 1.02]} />
        <meshStandardMaterial color={GOLD} flatShading />
      </mesh>
    </group>
  );
}

/**
 * Монголын өвлийн шөнө: цастай тал, гэр, шинэ жилийн гацуур.
 * Эхний зохиол (өвлийн өвгөн) энд өрнөнө.
 */
export default function Winter({ t = 0 }) {
  return (
    <group>
      {/* цастай газар */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#9FB2DE" roughness={1} />
      </mesh>
      {/* урд талын цасан толбо: гүн мэдрэмж нэмнэ */}
      <mesh position={[0, 0.012, 1.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[9, 4]} />
        <meshStandardMaterial color="#B3C4EA" roughness={1} />
      </mesh>

      {/* алсын цасан толгод */}
      <mesh position={[-3.4, 0, -9]}>
        <sphereGeometry args={[2.6, 10, 6]} />
        <meshStandardMaterial color="#6E82B8" flatShading roughness={1} />
      </mesh>
      <mesh position={[3.8, 0, -10]}>
        <sphereGeometry args={[3.0, 10, 6]} />
        <meshStandardMaterial color="#64789F" flatShading roughness={1} />
      </mesh>

      <Ger position={[-2.05, 0, -4.3]} />
      <NewYearTree position={[0, 0, -4.4]} t={t} />
      <Gift position={[-0.62, 0, -3.7]} color="#D4564A" size={0.3} />
      <Gift position={[0.55, 0, -3.6]} color="#4A7FD4" size={0.26} />
      <Gift position={[0.22, 0, -3.95]} color={GOLD} size={0.22} />

      <Pine position={[2.25, 0, -4.1]} h={2.0} color="#215C46" />
      <Pine position={[2.8, 0, -5.8]} h={1.5} color="#1B4C3A" />
      <Pine position={[-3.0, 0, -6.6]} h={1.7} color="#1B4C3A" />

      {/* од */}
      {Array.from({ length: 22 }, (_, i) => {
        const x = Math.sin(i * 51.3) * 7;
        const y = 4.6 + Math.abs(Math.cos(i * 23.7)) * 3.4;
        const tw = 0.5 + 0.5 * Math.abs(Math.sin(t * 1.3 + i));
        return (
          <mesh key={i} position={[x, y, -12]}>
            <boxGeometry args={[0.06, 0.06, 0.06]} />
            <meshBasicMaterial color="#FAF7F0" transparent opacity={tw} />
          </mesh>
        );
      })}

      <Snow t={t} count={130} width={13} depth={11} />
    </group>
  );
}
