import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { generateFibonacciSphere } from '../utils/math';
import { GLOBE_RADIUS, TOTAL_CARDS } from '../data';
import { SpatialTheme, stepGlobeKinematics } from '../utils/spatial';
import Card from './Card';

interface GlobeProps {
  userPhoto: string;
  theme: SpatialTheme;
  autoOrbit: boolean;
  rotationState: React.MutableRefObject<{ x: number; y: number }>;
  velocityState: React.MutableRefObject<{ x: number; y: number }>;
  isDragging: React.MutableRefObject<boolean>;
  lastInteraction: React.MutableRefObject<number>;
  onSelect: (image: string, location: string, info: string) => void;
  onHover?: (info: string) => void;
  onHoverOut?: () => void;
  onQuotaNotice?: (message: string) => void;
}

export default function Globe({
  userPhoto,
  theme,
  autoOrbit,
  rotationState,
  velocityState,
  isDragging,
  lastInteraction,
  onSelect,
  onHover,
  onHoverOut,
  onQuotaNotice,
}: GlobeProps) {
  const groupRef = useRef<THREE.Group>(null);

  const cardData = useMemo(() => {
    const rawPositions = generateFibonacciSphere(TOTAL_CARDS, GLOBE_RADIUS);
    return rawPositions.map((pos, idx) => ({
      position: pos,
      // Deterministic gentle scale variance so cards remain crisp and balanced
      scale: 0.72 + ((idx * 37) % 10) * 0.055,
    }));
  }, []);

  useFrame((_, delta) => {
    if (!groupRef.current) return;

    const next = stepGlobeKinematics(
      {
        rotationX: rotationState.current.x,
        rotationY: rotationState.current.y,
        velocityX: velocityState.current.x,
        velocityY: velocityState.current.y,
      },
      {
        isDragging: isDragging.current,
        autoOrbit,
        idleElapsedMs: Date.now() - lastInteraction.current,
        dtSeconds: delta,
      }
    );

    rotationState.current.x = next.rotationX;
    rotationState.current.y = next.rotationY;
    velocityState.current.x = next.velocityX;
    velocityState.current.y = next.velocityY;

    groupRef.current.rotation.x = next.rotationX;
    groupRef.current.rotation.y = next.rotationY;
  });

  return (
    <group ref={groupRef}>
      {cardData.map((data, i) => (
        <Card
          key={i}
          index={i}
          position={data.position}
          scale={data.scale}
          userPhoto={userPhoto}
          theme={theme}
          onSelect={(img, loc, info) => {
            if (!isDragging.current) {
              onSelect(img, loc, info);
            }
          }}
          onHover={onHover}
          onHoverOut={onHoverOut}
          onQuotaNotice={onQuotaNotice}
        />
      ))}
    </group>
  );
}
