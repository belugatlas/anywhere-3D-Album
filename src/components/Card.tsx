import * as THREE from 'three';
import { useMemo, useRef, useState, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CARD_WIDTH, CARD_HEIGHT, GLOBE_RADIUS, LOCATIONS, getClientId } from '../data';
import { SpatialTheme, getSpatialThemePalette } from '../utils/spatial';
import locationInfoMap from '../locationInfo.json';

interface CardProps {
  index: number;
  position: THREE.Vector3;
  scale?: number;
  userPhoto: string;
  theme: SpatialTheme;
  onSelect: (image: string, location: string, info: string) => void;
  onHover?: (info: string) => void;
  onHoverOut?: () => void;
  onQuotaNotice?: (message: string) => void;
}

const MAX_CONCURRENT_CARD_GENERATIONS = 3;
let activeCardRequests = 0;
let cooldownUntilMs = 0;
let loggedFallbackWarning = false;
let apiGenerationBlocked = false;

export function isApiGenerationBlocked(): boolean {
  return apiGenerationBlocked;
}

interface QueuedCardTask {
  run: () => void;
  cancelled: boolean;
}

const cardTaskQueue: QueuedCardTask[] = [];
const _radialDir = new THREE.Vector3();
const _targetPos = new THREE.Vector3();

function pumpCardQueue(): void {
  if (activeCardRequests >= MAX_CONCURRENT_CARD_GENERATIONS) return;
  const now = Date.now();
  if (cooldownUntilMs > now) {
    window.setTimeout(pumpCardQueue, cooldownUntilMs - now + 25);
    return;
  }

  while (
    activeCardRequests < MAX_CONCURRENT_CARD_GENERATIONS &&
    cardTaskQueue.length > 0
  ) {
    const next = cardTaskQueue.shift();
    if (!next || next.cancelled) continue;
    next.run();
  }
}

function enqueueCardGeneration(
  fn: (signal: AbortSignal) => Promise<void>
): () => void {
  const controller = new AbortController();
  const task: QueuedCardTask = {
    cancelled: false,
    run: () => {
      if (task.cancelled) {
        pumpCardQueue();
        return;
      }
      activeCardRequests += 1;
      void fn(controller.signal).finally(() => {
        activeCardRequests = Math.max(0, activeCardRequests - 1);
        pumpCardQueue();
      });
    },
  };
  cardTaskQueue.push(task);
  pumpCardQueue();

  return () => {
    task.cancelled = true;
    controller.abort();
  };
}

function buildFallbackInfo(location: string): string {
  const map = locationInfoMap as Record<string, string>;
  const paragraph =
    map[location] ||
    (location === 'Serengeti National Park, Tanzania'
      ? map['Serengeti Park, Tanzania']
      : undefined) ||
    `${location} is an iconic global landmark celebrated for its unforgettable scenery and history.`;
  return `# ${location}\n${paragraph}`;
}

function renderCardPlaceholderCanvas(
  location: string,
  index: number,
  isPending: boolean,
  theme: SpatialTheme
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 500;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palette = getSpatialThemePalette(theme);
  const topHex = palette.cardPaletteTop[index % palette.cardPaletteTop.length];
  const botHex = palette.cardPaletteBottom[index % palette.cardPaletteBottom.length];

  const grad = ctx.createLinearGradient(0, 0, 0, 500);
  grad.addColorStop(0, topHex);
  grad.addColorStop(1, botHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 400, 500);

  // Subtle spatial coordinate grid lines in dark blue mode
  if (theme === 'dark') {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 80; y < 500; y += 80) {
      ctx.beginPath();
      ctx.moveTo(24, y);
      ctx.lineTo(376, y);
      ctx.stroke();
    }
  }

  // Outer hairline frame
  ctx.strokeStyle = palette.cardBorderColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 364, 464);

  // Spatial corner ticks
  const tick = 16;
  ctx.strokeStyle = palette.cardSubtextColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(18, 18 + tick);
  ctx.lineTo(18, 18);
  ctx.lineTo(18 + tick, 18);
  // Top-right
  ctx.moveTo(382 - tick, 18);
  ctx.lineTo(382, 18);
  ctx.lineTo(382, 18 + tick);
  // Bottom-left
  ctx.moveTo(18, 482 - tick);
  ctx.lineTo(18, 482);
  ctx.lineTo(18 + tick, 482);
  // Bottom-right
  ctx.moveTo(382 - tick, 482);
  ctx.lineTo(382, 482);
  ctx.lineTo(382, 482 - tick);
  ctx.stroke();

  // Top index marker
  ctx.fillStyle = palette.cardSubtextColor;
  ctx.textAlign = 'left';
  ctx.font = '500 13px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(String(index + 1).padStart(2, '0'), 34, 46);

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.cardTextColor;
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';

  const words = location.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > 300 && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  const startY = 250 - ((lines.length - 1) * 30) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 200, startY + idx * 30);
  });

  if (isPending) {
    ctx.fillStyle = palette.cardSubtextColor;
    ctx.font = '500 12px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText('PREPARING SCENE', 200, 444);
  }

  return canvas;
}

function loadTextureFromDataUrl(dataUrl: string): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export default function Card({
  index,
  position,
  scale = 1,
  userPhoto,
  theme,
  onSelect,
  onHover,
  onHoverOut,
  onQuotaNotice,
}: CardProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { invalidate } = useThree();
  const [hovered, setHovered] = useState(false);
  const [cardInfo, setCardInfo] = useState<{
    base64: string;
    location: string;
    info: string;
    isFallbackCanvas: boolean;
  } | null>(null);

  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  // Re-render procedural card texture immediately if theme switches and we are showing a fallback canvas
  useEffect(() => {
    if (!cardInfo || !cardInfo.isFallbackCanvas) return;
    const canvas = renderCardPlaceholderCanvas(cardInfo.location, index, false, theme);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const nextTex = new THREE.CanvasTexture(canvas);
    nextTex.colorSpace = THREE.SRGBColorSpace;
    nextTex.minFilter = THREE.LinearMipmapLinearFilter;
    nextTex.generateMipmaps = true;
    setTexture(nextTex);
    setCardInfo((prev) => (prev ? { ...prev, base64: dataUrl } : prev));
    invalidate();
  }, [theme]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let active = true;
    const defaultLocation = LOCATIONS[index % LOCATIONS.length];

    const replaceTexture = (nextTex: THREE.Texture) => {
      setTexture(nextTex);
      invalidate();
    };

    const initialCanvas = renderCardPlaceholderCanvas(defaultLocation, index, true, theme);
    const initialTex = new THREE.CanvasTexture(initialCanvas);
    initialTex.colorSpace = THREE.SRGBColorSpace;
    initialTex.minFilter = THREE.LinearMipmapLinearFilter;
    initialTex.generateMipmaps = true;
    replaceTexture(initialTex);

    const applyFallbackCard = (locName: string, infoText?: string) => {
      if (!active) return;
      const fallbackCanvas = renderCardPlaceholderCanvas(locName, index, false, theme);
      const fallbackDataUrl = fallbackCanvas.toDataURL('image/jpeg', 0.88);
      const fallbackTex = new THREE.CanvasTexture(fallbackCanvas);
      fallbackTex.colorSpace = THREE.SRGBColorSpace;
      fallbackTex.minFilter = THREE.LinearMipmapLinearFilter;
      fallbackTex.generateMipmaps = true;
      replaceTexture(fallbackTex);
      setCardInfo({
        base64: fallbackDataUrl,
        location: locName,
        info: infoText || buildFallbackInfo(locName),
        isFallbackCanvas: true,
      });
    };

    const cancelQueued = enqueueCardGeneration(async (signal) => {
      if (apiGenerationBlocked) {
        applyFallbackCard(defaultLocation);
        return;
      }
      try {
        const res = await fetch('/api/generate-location', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-client-id': getClientId() },
          body: JSON.stringify({ index, userImageBase64: userPhoto }),
          signal,
        });

        if (res.status === 401 || res.status === 403) {
          apiGenerationBlocked = true;
          applyFallbackCard(defaultLocation);
          return;
        }

        const contentType = res.headers.get('content-type') || '';
        const parsedBody = contentType.includes('application/json')
          ? await res.json().catch(() => null)
          : null;

        if (
          res.status === 429 &&
          (parsedBody?.code === 'QUOTA_EXCEEDED' || parsedBody?.paidKeyRequired)
        ) {
          apiGenerationBlocked = true;
          if (typeof parsedBody?.error === 'string' && parsedBody.error) {
            onQuotaNotice?.(parsedBody.error);
          }
          const resolvedLoc =
            typeof parsedBody?.location === 'string' && parsedBody.location
              ? parsedBody.location
              : defaultLocation;
          const resolvedInf =
            typeof parsedBody?.info === 'string' && parsedBody.info
              ? parsedBody.info
              : buildFallbackInfo(resolvedLoc);
          applyFallbackCard(resolvedLoc, resolvedInf);
          return;
        }

        if (res.status === 429) {
          const rawRetry = res.headers.get('retry-after');
          let retryMs = 4000;
          if (rawRetry) {
            const parsedSec = Number(rawRetry);
            if (Number.isFinite(parsedSec)) {
              retryMs = parsedSec * 1000;
            } else {
              const parsedDate = Date.parse(rawRetry);
              if (Number.isFinite(parsedDate)) {
                retryMs = Math.max(0, parsedDate - Date.now());
              }
            }
          }
          cooldownUntilMs = Math.max(
            cooldownUntilMs,
            Date.now() + Math.min(Math.max(retryMs, 2000), 12000)
          );
        }

        if (!res.ok || !parsedBody) {
          if (!loggedFallbackWarning) {
            loggedFallbackWarning = true;
            console.warn(`Card generation returned HTTP ${res.status}; using fallback card.`);
          }
          applyFallbackCard(defaultLocation);
          return;
        }

        const data = parsedBody;
        if (!active) return;

        const resolvedLocation =
          typeof data?.location === 'string' && data.location
            ? data.location
            : defaultLocation;
        const resolvedInfo =
          typeof data?.info === 'string' && data.info
            ? data.info
            : buildFallbackInfo(resolvedLocation);

        if (
          data?.success &&
          typeof data.base64 === 'string' &&
          data.base64.startsWith('data:image/')
        ) {
          const loadedTex = await loadTextureFromDataUrl(data.base64);
          if (!active) {
            loadedTex?.dispose();
            return;
          }
          if (loadedTex) {
            setCardInfo({
              base64: data.base64,
              location: resolvedLocation,
              info: resolvedInfo,
              isFallbackCanvas: false,
            });
            replaceTexture(loadedTex);
            return;
          }
        }

        applyFallbackCard(resolvedLocation, resolvedInfo);
      } catch (e) {
        if ((e as any)?.name === 'AbortError' || !active) return;
        if (!loggedFallbackWarning) {
          loggedFallbackWarning = true;
          console.warn('Card generation degraded to local placeholder:', e);
        }
        applyFallbackCard(defaultLocation);
      }
    });

    return () => {
      active = false;
      cancelQueued();
    };
  }, [index, userPhoto]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (hovered && cardInfo && onHover) {
      onHover(cardInfo.info);
    }
  }, [cardInfo, hovered, onHover]);

  const rotationQuaternion = useMemo(() => {
    const dummy = new THREE.Object3D();
    dummy.position.copy(position);
    dummy.lookAt(position.clone().multiplyScalar(2));
    return dummy.quaternion.clone();
  }, [position]);

  const { outerGeometry, innerGeometry } = useMemo(() => {
    const width = CARD_WIDTH * scale;
    const height = CARD_HEIGHT * scale;
    const outer = new THREE.PlaneGeometry(width, height, 24, 24);
    const pos = outer.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);

      const theta = x / GLOBE_RADIUS;
      const phi = y / GLOBE_RADIUS;

      const newX = GLOBE_RADIUS * Math.sin(theta) * Math.cos(phi);
      const newY = GLOBE_RADIUS * Math.sin(phi);
      const newZ = GLOBE_RADIUS * Math.cos(theta) * Math.cos(phi) - GLOBE_RADIUS;

      pos.setXYZ(i, newX, newY, newZ);
    }

    outer.computeVertexNormals();

    // Clone geometry with horizontally flipped UVs for the sphere-interior view so text never mirrors
    const inner = outer.clone();
    const uv = inner.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, 1 - uv.getX(i));
    }
    uv.needsUpdate = true;

    return { outerGeometry: outer, innerGeometry: inner };
  }, [scale]);

  useEffect(() => {
    return () => {
      outerGeometry.dispose();
      innerGeometry.dispose();
    };
  }, [outerGeometry, innerGeometry]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;
    const dt = Math.min(delta, 0.05);
    const targetScale = hovered ? 1.07 : 1.0;
    const nextScale = THREE.MathUtils.damp(group.scale.x, targetScale, 10, dt);
    group.scale.setScalar(nextScale);

    _radialDir.copy(position).normalize();
    const lift = hovered ? 0.35 : 0;
    _targetPos.copy(position).addScaledVector(_radialDir, lift);
    group.position.lerp(_targetPos, 1 - Math.exp(-10 * dt));
  });

  return (
    <group
      position={position}
      quaternion={rotationQuaternion}
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        if (cardInfo) {
          onSelect(cardInfo.base64, cardInfo.location, cardInfo.info);
        }
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
        invalidate();
        if (cardInfo && onHover) {
          onHover(cardInfo.info);
        }
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
        invalidate();
        if (onHoverOut) {
          onHoverOut();
        }
      }}
    >
      <mesh geometry={outerGeometry}>
        {texture && (
          <meshBasicMaterial
            map={texture}
            side={THREE.FrontSide}
            toneMapped={false}
          />
        )}
      </mesh>
      <mesh geometry={innerGeometry}>
        {texture && (
          <meshBasicMaterial
            map={texture}
            side={THREE.BackSide}
            toneMapped={false}
          />
        )}
      </mesh>
    </group>
  );
}
