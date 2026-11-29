import React from 'react';

/**
 * Түрээсийн өрөө. Камер [0, 1.5, 8]-аас хардаг тул бүх эд зүйлийг
 * дэлгэцэнд багтаахаар арын хананд ойрхон, голд нь байрлуулсан.
 * Том цонх нь хоёр дүрийн хооронд байх бөгөөд арын гэрэл болно.
 */
export default function Room({ t = 0 }) {
  const towers = [
    { x: -1.35, h: 1.5 },
    { x: -0.75, h: 2.1 },
    { x: -0.15, h: 1.2 },
    { x: 0.5, h: 1.9 },
    { x: 1.15, h: 1.4 },
  ];

  return (
    <group>
      {/* шал */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color="#3E3048" roughness={0.95} />
      </mesh>
      {/* хивс */}
      <mesh position={[0, 0.011, 0.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.4, 3.4]} />
        <meshStandardMaterial color="#2A2456" roughness={1} />
      </mesh>

      {/* арын хана */}
      <mesh position={[0, 2.8, -4.5]}>
        <boxGeometry args={[16, 5.6, 0.3]} />
        <meshStandardMaterial color="#232E66" flatShading />
      </mesh>

      {/* том цонх: шөнийн хот */}
      <mesh position={[0, 2.25, -4.33]}>
        <boxGeometry args={[3.7, 2.5, 0.06]} />
        <meshStandardMaterial color="#1A2B6E" emissive="#24397F" emissiveIntensity={0.9} flatShading />
      </mesh>
      {towers.map((tw, i) => (
        <group key={i}>
          <mesh position={[tw.x, 1.2 + tw.h / 2, -4.30]}>
            <boxGeometry args={[0.34, tw.h, 0.05]} />
            <meshBasicMaterial color="#0C1538" />
          </mesh>
          {/* цонхны гэрлүүд */}
          {[0.25, 0.5, 0.75].map((k) => (
            <mesh key={k} position={[tw.x + (k > 0.4 ? 0.07 : -0.07), 1.25 + tw.h * k, -4.27]}>
              <boxGeometry args={[0.09, 0.09, 0.04]} />
              <meshBasicMaterial color="#F2D58A" />
            </mesh>
          ))}
        </group>
      ))}
      {/* цонхны алтан хүрээ */}
      <mesh position={[0, 2.25, -4.24]}>
        <boxGeometry args={[3.8, 0.07, 0.04]} />
        <meshBasicMaterial color="#D4A640" />
      </mesh>
      <mesh position={[0, 1.0, -4.24]}>
        <boxGeometry args={[3.8, 0.07, 0.04]} />
        <meshBasicMaterial color="#D4A640" />
      </mesh>

      {/* зүүн талд шүүгээ */}
      <mesh position={[-2.45, 1.05, -3.9]}>
        <boxGeometry args={[1.2, 2.1, 0.6]} />
        <meshStandardMaterial color="#3B2E26" flatShading />
      </mesh>
      <mesh position={[-2.45, 1.05, -3.58]}>
        <boxGeometry args={[0.05, 1.9, 0.02]} />
        <meshStandardMaterial color="#D4A640" />
      </mesh>

      {/* баруун талд ширээ, зөөлөн гэрэл */}
      <mesh position={[2.35, 0.68, -3.9]}>
        <boxGeometry args={[1.5, 0.1, 0.7]} />
        <meshStandardMaterial color="#3B2E26" flatShading />
      </mesh>
      <mesh position={[2.35, 0.33, -3.9]}>
        <boxGeometry args={[1.3, 0.6, 0.6]} />
        <meshStandardMaterial color="#2C2340" flatShading />
      </mesh>
      <mesh position={[2.35, 0.92, -3.9]}>
        <boxGeometry args={[0.34, 0.38, 0.34]} />
        <meshBasicMaterial color="#F2D58A" />
      </mesh>
      <pointLight position={[2.35, 1.3, -3.4]} intensity={30} distance={8} color="#F2D58A" />

      {/* хөшиг: намуухан хөдөлнө */}
      <mesh position={[-1.95 + Math.sin(t * 0.8) * 0.05, 2.25, -4.20]}>
        <boxGeometry args={[0.55, 2.6, 0.03]} />
        <meshStandardMaterial color="#2E3A78" flatShading />
      </mesh>
      <mesh position={[1.95 - Math.sin(t * 0.8) * 0.05, 2.25, -4.20]}>
        <boxGeometry args={[0.55, 2.6, 0.03]} />
        <meshStandardMaterial color="#2E3A78" flatShading />
      </mesh>
    </group>
  );
}
