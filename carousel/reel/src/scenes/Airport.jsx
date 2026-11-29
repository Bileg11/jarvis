import React from 'react';

/** Пудун нисэх буудлын ирэх танхим: цонхтой хана, гадна онгоц. */
export default function Airport({ t = 0 }) {
  return (
    <group>
      {/* шал */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial color="#1E2A58" roughness={0.6} metalness={0.1} />
      </mesh>
      {/* шалны зурвас */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 40]} />
        <meshStandardMaterial color="#27336E" roughness={0.5} />
      </mesh>

      {/* арын хана */}
      <mesh position={[0, 3.2, -7]}>
        <boxGeometry args={[26, 6.4, 0.3]} />
        <meshStandardMaterial color="#1F2B60" flatShading />
      </mesh>
      {/* цонхны зурвас */}
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh key={i} position={[(i - 4) * 2.5, 2.3, -6.82]}>
          <boxGeometry args={[2.1, 3.0, 0.06]} />
          <meshStandardMaterial color="#2B3E86" emissive="#2A3F8C" emissiveIntensity={0.9} flatShading />
        </mesh>
      ))}
      {/* таазны гэрэл */}
      {Array.from({ length: 5 }).map((_, i) => (
        <mesh key={i} position={[(i - 2) * 3.4, 4.6, -1]}>
          <boxGeometry args={[2.2, 0.08, 0.5]} />
          <meshBasicMaterial color="#F2D58A" />
        </mesh>
      ))}

      {/* гадна зогсож буй онгоц */}
      <group position={[3.4, 1.5, -11]} rotation={[0, -0.35, 0]}>
        <mesh>
          <cylinderGeometry args={[0.5, 0.5, 6.4, 8]} />
          <meshStandardMaterial color="#E8ECF8" flatShading />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0.1, 0]}>
          <boxGeometry args={[0.12, 7.2, 1.2]} />
          <meshStandardMaterial color="#D8DEF0" flatShading />
        </mesh>
        <mesh position={[0, 1.4, -2.6]} rotation={[0.3, 0, 0]}>
          <boxGeometry args={[0.1, 1.8, 1.1]} />
          <meshStandardMaterial color="#0E2A78" flatShading />
        </mesh>
      </group>

      {/* тээш авах эргэлддэг зурвас */}
      <mesh position={[-3.6, 0.3, -2.4]} rotation={[0, 0.2, 0]}>
        <boxGeometry args={[5.2, 0.6, 1.5]} />
        <meshStandardMaterial color="#1A2451" flatShading />
      </mesh>
      <mesh position={[-3.6 + Math.sin(t * 0.6) * 1.8, 0.78, -2.4]} rotation={[0, 0.2, 0]}>
        <boxGeometry args={[0.6, 0.4, 0.4]} />
        <meshStandardMaterial color="#D4A640" flatShading />
      </mesh>
    </group>
  );
}
