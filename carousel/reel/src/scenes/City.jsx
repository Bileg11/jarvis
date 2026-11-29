import React from 'react';

const GOLD = '#D4A640';

/** Цонхны гэрэл: жижиг box-уудыг торлож байрлуулна. */
function Windows({ w, h, d, rows = 8, cols = 3, color = '#F2D58A' }) {
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r * 7 + c * 3) % 4 === 0) continue; // зарим нь унтраалттай
      out.push(
        <mesh
          key={`${r}-${c}`}
          position={[(c - (cols - 1) / 2) * (w / cols) * 0.8, (r + 0.6) * (h / rows), d / 2 + 0.01]}
        >
          <boxGeometry args={[w / cols * 0.4, h / rows * 0.32, 0.02]} />
          <meshBasicMaterial color={color} />
        </mesh>,
      );
    }
  }
  return <group>{out}</group>;
}

function Tower({ position, w = 1, h = 4, d = 1, color = '#16235E' }) {
  return (
    <group position={position}>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={color} flatShading roughness={0.9} />
      </mesh>
      <Windows w={w} h={h} d={d} rows={Math.round(h * 2)} cols={3} />
    </group>
  );
}

/** Shanghai Tower: мушгирсан, дээшээ нарийссан цамхаг. */
function ShanghaiTower({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 3.2, 0]} rotation={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.42, 0.95, 6.4, 5, 1]} />
        <meshStandardMaterial color="#1B2A66" flatShading roughness={0.75} metalness={0.25} />
      </mesh>
      <mesh position={[0, 6.6, 0]}>
        <coneGeometry args={[0.4, 0.8, 5]} />
        <meshBasicMaterial color={GOLD} />
      </mesh>
    </group>
  );
}

/** Oriental Pearl: хоёр бөмбөлөгтэй цамхаг. */
function PearlTower({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 2.4, 0]}>
        <cylinderGeometry args={[0.12, 0.18, 4.8, 6]} />
        <meshStandardMaterial color="#1B2A66" flatShading />
      </mesh>
      <mesh position={[0, 2.2, 0]}>
        <sphereGeometry args={[0.55, 10, 8]} />
        <meshStandardMaterial color="#8E2E6B" flatShading emissive="#5A1B45" emissiveIntensity={0.6} />
      </mesh>
      <mesh position={[0, 3.9, 0]}>
        <sphereGeometry args={[0.34, 10, 8]} />
        <meshStandardMaterial color="#8E2E6B" flatShading emissive="#5A1B45" emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

/** Шанхайн тэнгэрийн шугам: хоёр дүр хотын төвд зогсож байна. */
export default function City({ t = 0 }) {
  return (
    <group>
      {/* газар */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#12204F" roughness={1} />
      </mesh>
      {/* голын тусгал маягийн зурвас */}
      <mesh position={[0, 0.01, -6]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[60, 5]} />
        <meshStandardMaterial color="#0E2A78" roughness={0.3} metalness={0.5} />
      </mesh>

      <group position={[0, 0, -11]}>
        <ShanghaiTower position={[1.6, 0, 0]} />
        <PearlTower position={[-2.1, 0, 0.6]} />
        <Tower position={[-4.6, 0, -0.4]} w={1.3} h={4.4} d={1.2} />
        <Tower position={[4.4, 0, -0.6]} w={1.5} h={5.2} d={1.3} color="#141F55" />
        <Tower position={[-0.2, 0, -1.8]} w={1.1} h={3.2} d={1.1} color="#111B4B" />
        <Tower position={[6.6, 0, 0.4]} w={1.2} h={2.8} d={1.2} />
        <Tower position={[-6.8, 0, 0.2]} w={1.2} h={3.6} d={1.2} color="#141F55" />
      </group>

      {/* дээгүүр нисэх онгоцны гэрэл */}
      <mesh position={[((t * 1.2) % 16) - 8, 6.4, -6]}>
        <sphereGeometry args={[0.07, 6, 6]} />
        <meshBasicMaterial color="#F2D58A" />
      </mesh>
    </group>
  );
}
