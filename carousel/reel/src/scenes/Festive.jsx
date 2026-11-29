import React from 'react';
import City from './City.jsx';
import Snow from '../Snow.jsx';

const GOLD = '#D4A640';
const WARM = '#F2D58A';

/** Christmas market-ийн лангуу: судалтай саравч, дулаан гэрэл. */
function Stall({ position = [0, 0, 0], flip = 1, t = 0 }) {
  const stripes = 6;
  return (
    <group position={position} rotation={[0, flip * 0.26, 0]}>
      {/* тавцан */}
      <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.25, 0.88, 0.62]} />
        <meshStandardMaterial color="#5A3A2A" flatShading roughness={0.9} />
      </mesh>
      {/* баганууд */}
      <mesh position={[-0.58, 0.95, 0.26]} castShadow>
        <boxGeometry args={[0.07, 1.02, 0.07]} />
        <meshStandardMaterial color="#3B2A1E" flatShading />
      </mesh>
      <mesh position={[0.58, 0.95, 0.26]} castShadow>
        <boxGeometry args={[0.07, 1.02, 0.07]} />
        <meshStandardMaterial color="#3B2A1E" flatShading />
      </mesh>
      {/* судалтай саравч */}
      {Array.from({ length: stripes }, (_, i) => (
        <mesh
          key={i}
          position={[(i - (stripes - 1) / 2) * (1.4 / stripes), 1.5, 0.08]}
          rotation={[-0.22, 0, 0]}
          castShadow
        >
          <boxGeometry args={[1.4 / stripes, 0.1, 0.92]} />
          <meshStandardMaterial
            color={i % 2 === 0 ? '#D4564A' : '#FAF7F0'}
            flatShading
            roughness={0.85}
          />
        </mesh>
      ))}
      {/* цасан бүрхүүл саравч дээр */}
      <mesh position={[0, 1.58, -0.02]} rotation={[-0.22, 0, 0]}>
        <boxGeometry args={[1.42, 0.05, 0.9]} />
        <meshStandardMaterial color="#F4F7FF" flatShading />
      </mesh>
      {/* лангуун дээрх бараа */}
      <mesh position={[-0.3, 0.98, 0.1]}>
        <boxGeometry args={[0.2, 0.2, 0.2]} />
        <meshStandardMaterial color={GOLD} flatShading />
      </mesh>
      <mesh position={[0.26, 0.96, 0.12]}>
        <boxGeometry args={[0.16, 0.16, 0.16]} />
        <meshStandardMaterial color="#6FD4C8" flatShading />
      </mesh>
      {/* дүүжин дэнлүү: намуухан найгана */}
      <mesh position={[0, 1.3 + Math.sin(t * 1.4) * 0.02, 0.42]}>
        <boxGeometry args={[0.13, 0.18, 0.13]} />
        <meshBasicMaterial color={WARM} />
      </mesh>
      <pointLight position={[0, 1.25, 0.7]} intensity={7} distance={4} color={WARM} />
    </group>
  );
}

/** Дүүгүүр: аажим эргэнэ. */
function FerrisWheel({ position = [0, 0, 0], r = 1.5, t = 0 }) {
  const cabins = 10;
  return (
    <group position={position}>
      {/* тулгуур */}
      <mesh position={[-0.34, -r * 0.55, 0]} rotation={[0, 0, 0.22]}>
        <boxGeometry args={[0.1, r * 1.15, 0.1]} />
        <meshStandardMaterial color="#1B2A66" flatShading />
      </mesh>
      <mesh position={[0.34, -r * 0.55, 0]} rotation={[0, 0, -0.22]}>
        <boxGeometry args={[0.1, r * 1.15, 0.1]} />
        <meshStandardMaterial color="#1B2A66" flatShading />
      </mesh>

      <group rotation={[0, 0, t * 0.22]}>
        {/* хүрд */}
        <mesh>
          <torusGeometry args={[r, 0.045, 6, 24]} />
          <meshBasicMaterial color={GOLD} />
        </mesh>
        <mesh>
          <torusGeometry args={[r * 0.62, 0.035, 6, 20]} />
          <meshBasicMaterial color="#8FA6FF" />
        </mesh>
        {/* хөндлөвч ба бүхээг */}
        {Array.from({ length: cabins }, (_, i) => {
          const a = (i / cabins) * Math.PI * 2;
          const cx = Math.cos(a) * r;
          const cy = Math.sin(a) * r;
          const hue = ['#F2D58A', '#D4564A', '#6FD4C8', '#FAF7F0'][i % 4];
          return (
            <group key={i}>
              <mesh position={[cx / 2, cy / 2, 0]} rotation={[0, 0, a]}>
                <boxGeometry args={[r, 0.025, 0.025]} />
                <meshBasicMaterial color="#5E79C8" />
              </mesh>
              {/* бүхээг нь үргэлж доош харна (эргэлтийг нөхнө) */}
              <group position={[cx, cy, 0]} rotation={[0, 0, -t * 0.22]}>
                <mesh position={[0, -0.14, 0]}>
                  <boxGeometry args={[0.17, 0.17, 0.17]} />
                  <meshBasicMaterial color={hue} />
                </mesh>
              </group>
            </group>
          );
        })}
      </group>
    </group>
  );
}

/** Гэрлэн чимэглэлийн утас: хоёр цэгийн хооронд унжсан. */
function StringLights({ from = [-3, 2.6, -3], to = [3, 2.6, -3], count = 18, sag = 0.5, t = 0 }) {
  return (
    <group>
      {Array.from({ length: count }, (_, i) => {
        const k = i / (count - 1);
        const x = from[0] + (to[0] - from[0]) * k;
        const z = from[2] + (to[2] - from[2]) * k;
        // унжилт: голдоо хамгийн доош
        const y = from[1] + (to[1] - from[1]) * k - Math.sin(k * Math.PI) * sag;
        const blink = 0.5 + 0.5 * Math.abs(Math.sin(t * 2.1 + i * 0.9));
        const palette = [WARM, '#D4564A', '#6FD4C8', GOLD];
        return (
          <mesh key={i} position={[x, y, z]}>
            <boxGeometry args={[0.09, 0.09, 0.09]} />
            <meshBasicMaterial color={palette[i % palette.length]} transparent opacity={blink} />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * Шанхайн шинэ жил: хотын тэнгэрийн шугам дээр нь баярын чимэглэл.
 * Хоёр дахь зохиол (Шанхайд шинэ жил гоё болдог уу) энд өрнөнө.
 */
export default function Festive({ t = 0 }) {
  return (
    <group>
      {/* үндсэн хот: цамхагууд, гол, нисэх онгоц */}
      <City t={t} />

      {/* Гэрэлтсэн талбай: урд тал хэт хоосон хар болохоос сэргийлнэ.
          Радиусыг том авсан учир нь дугуйн ирмэг кадрын доод хэсэгт
          харагдвал хадмалын ард хачин нуман зураас үүсгэнэ. */}
      <mesh position={[0, 0.014, 0.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[7, 48]} />
        <meshStandardMaterial color="#1C2F6B" roughness={0.55} metalness={0.25} />
      </mesh>

      {/* баярын лангуунууд: дүрүүдийн ард далдрахгүйн тулд хажуу тийш нь */}
      <Stall position={[-2.7, 0, -6.0]} flip={1} t={t} />
      <Stall position={[2.3, 0, -5.6]} flip={-1} t={t} />

      {/* дүүгүүр: алсад, аажим эргэнэ */}
      <FerrisWheel position={[-2.45, 2.6, -9.2]} r={1.3} t={t} />

      {/* гэрлэн чимэглэл: дүрүүдийн дээгүүр */}
      <StringLights from={[-2.6, 3.0, -4.2]} to={[2.6, 3.0, -4.2]} count={20} sag={0.5} t={t} />

      {/* цас */}
      <Snow t={t} count={150} width={12} depth={11} opacity={0.9} />
    </group>
  );
}
