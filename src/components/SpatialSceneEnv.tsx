import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  GLOBE_RADIUS,
  SpatialTheme,
  getSpatialThemePalette,
} from '../utils/spatial';
import { isSoftwareGl, scheduleAfterDraw } from '../utils/webgl';

const STAR_COUNT = 220;

export function SpatialEnvironment({ theme }: { theme: SpatialTheme }) {
  const { scene, gl, invalidate } = useThree();
  const palette = getSpatialThemePalette(theme);

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();
    invalidate();

    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene, invalidate]);

  useEffect(() => {
    const bgColor = new THREE.Color(palette.sceneBackground);
    scene.background = bgColor;
    scene.fog = new THREE.FogExp2(palette.fogColor, palette.fogDensity);
    invalidate();
  }, [scene, palette.sceneBackground, palette.fogColor, palette.fogDensity, invalidate]);

  return (
    <>
      <hemisphereLight
        args={[palette.fillSkyColor, palette.fillGroundColor, theme === 'dark' ? 0.95 : 0.85]}
      />
      <directionalLight
        position={[14, 18, 12]}
        intensity={theme === 'dark' ? 1.45 : 1.25}
        color={palette.keyLightColor}
      />
      <directionalLight
        position={[-16, -10, -14]}
        intensity={theme === 'dark' ? 0.85 : 0.55}
        color={palette.rimLightColor}
      />
    </>
  );
}

export function SpatialArmillaryShell({
  theme,
  autoOrbit,
}: {
  theme: SpatialTheme;
  autoOrbit: boolean;
}) {
  const palette = getSpatialThemePalette(theme);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const midRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const starsRef = useRef<THREE.InstancedMesh>(null);

  const ringNodePositions = useMemo(() => {
    const radius = GLOBE_RADIUS * 1.32;
    return [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].map(
      (angle) =>
        [Math.cos(angle) * radius, 0, Math.sin(angle) * radius] as [
          number,
          number,
          number,
        ]
    );
  }, []);

  useEffect(() => {
    const mesh = starsRef.current;
    if (!mesh) return;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const baseColor = new THREE.Color(palette.starColor);

    for (let i = 0; i < STAR_COUNT; i++) {
      // Deterministic spherical distribution using golden angle
      const t = i / STAR_COUNT;
      const y = 1 - t * 2;
      const rXZ = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * 2.399963229728653;
      const dist = 19 + ((i * 73) % 23);

      dummy.position.set(
        Math.cos(theta) * rXZ * dist,
        y * dist,
        Math.sin(theta) * rXZ * dist
      );
      const s = 0.035 + ((i * 19) % 10) * 0.008;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      const brightness = 0.65 + ((i * 31) % 35) / 100;
      color.copy(baseColor).multiplyScalar(brightness);
      mesh.setColorAt(i, color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [palette.starColor]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const speed = autoOrbit ? 1 : 0.25;
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += dt * 0.06 * speed;
    }
    if (midRingRef.current) {
      midRingRef.current.rotation.y -= dt * 0.085 * speed;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.x += dt * 0.05 * speed;
    }
    if (coreRef.current) {
      coreRef.current.rotation.y += dt * 0.12 * speed;
      coreRef.current.rotation.x += dt * 0.04 * speed;
    }
  });

  const ringOpacity = theme === 'dark' ? 0.55 : 0.35;

  return (
    <group>
      {/* Multi-part armillary spatial rings */}
      <group rotation={[Math.PI / 7, 0.25, 0]}>
        <mesh ref={outerRingRef}>
          <torusGeometry args={[GLOBE_RADIUS * 1.32, 0.018, 12, 128]} />
          <meshStandardMaterial
            color={palette.ringPrimary}
            metalness={0.85}
            roughness={0.22}
            transparent
            opacity={ringOpacity}
          />
        </mesh>
        {ringNodePositions.map((pos, idx) => (
          <mesh key={idx} position={pos}>
            <octahedronGeometry args={[0.08, 0]} />
            <meshStandardMaterial
              color={palette.ringPrimary}
              metalness={0.9}
              roughness={0.18}
              emissive={palette.ringPrimary}
              emissiveIntensity={theme === 'dark' ? 0.45 : 0.1}
            />
          </mesh>
        ))}
      </group>

      <mesh ref={midRingRef} rotation={[-Math.PI / 4.2, 0.5, 0.3]}>
        <torusGeometry args={[GLOBE_RADIUS * 1.4, 0.012, 10, 120]} />
        <meshStandardMaterial
          color={palette.ringSecondary}
          metalness={0.8}
          roughness={0.38}
          transparent
          opacity={theme === 'dark' ? 0.42 : 0.28}
        />
      </mesh>

      <mesh ref={innerRingRef} rotation={[Math.PI / 2.2, -0.4, 0]}>
        <torusGeometry args={[GLOBE_RADIUS * 1.24, 0.01, 10, 112]} />
        <meshStandardMaterial
          color={palette.ringPrimary}
          metalness={0.75}
          roughness={0.28}
          transparent
          opacity={theme === 'dark' ? 0.32 : 0.2}
        />
      </mesh>

      {/* Geodesic Spatial Core visible when zooming inside the sphere */}
      <mesh ref={coreRef}>
        <icosahedronGeometry args={[GLOBE_RADIUS * 0.22, 1]} />
        <meshBasicMaterial
          color={palette.coreWireframe}
          wireframe
          transparent
          opacity={theme === 'dark' ? 0.22 : 0.16}
        />
      </mesh>

      {/* Instanced Starfield */}
      <instancedMesh ref={starsRef} args={[undefined, undefined, STAR_COUNT]}>
        <icosahedronGeometry args={[1, 0]} />
        <meshBasicMaterial
          color={palette.starColor}
          transparent
          opacity={theme === 'dark' ? 0.78 : 0.42}
        />
      </instancedMesh>
    </group>
  );
}

export function SoftwareGlPacer({
  active,
}: {
  active: boolean;
}) {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    if (!isSoftwareGl || !active) return;

    let cancelPending: (() => void) | null = null;
    let alive = true;

    const step = () => {
      if (!alive) return;
      invalidate();
      cancelPending = scheduleAfterDraw(gl.getContext(), step);
    };

    cancelPending = scheduleAfterDraw(gl.getContext(), step);

    return () => {
      alive = false;
      cancelPending?.();
    };
  }, [gl, invalidate, active]);

  return null;
}
