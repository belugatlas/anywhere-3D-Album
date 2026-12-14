export type SpatialTheme = 'dark' | 'light';
export type CameraPreset = 'orbit' | 'inspect' | 'inside';

export const GLOBE_RADIUS = 6.0;
export const CARD_WIDTH = 1.8;
export const CARD_HEIGHT = 2.4;
export const TOTAL_CARDS = 48;

export interface GlobeKinematicsState {
  rotationX: number;
  rotationY: number;
  velocityX: number;
  velocityY: number;
}

export interface SpatialThemePalette {
  id: SpatialTheme;
  label: string;
  sceneBackground: string;
  fogColor: string;
  fogDensity: number;
  ringPrimary: string;
  ringSecondary: string;
  coreWireframe: string;
  starColor: string;
  keyLightColor: string;
  fillSkyColor: string;
  fillGroundColor: string;
  rimLightColor: string;
  cardPaletteTop: string[];
  cardPaletteBottom: string[];
  cardBorderColor: string;
  cardTextColor: string;
  cardSubtextColor: string;
}

const DARK_BLUE_PALETTE: SpatialThemePalette = {
  id: 'dark',
  label: 'Dark Blue',
  sceneBackground: '#040B1A',
  fogColor: '#040B1A',
  fogDensity: 0.016,
  ringPrimary: '#38BDF8',
  ringSecondary: '#1D4ED8',
  coreWireframe: '#60A5FA',
  starColor: '#BAE6FD',
  keyLightColor: '#DBEAFE',
  fillSkyColor: '#3B82F6',
  fillGroundColor: '#050C1D',
  rimLightColor: '#93C5FD',
  cardPaletteTop: ['#0B1730', '#0D1B38', '#09152B', '#0F2040'],
  cardPaletteBottom: ['#050B18', '#060E20', '#040915', '#071126'],
  cardBorderColor: 'rgba(96, 165, 250, 0.36)',
  cardTextColor: '#E2EEFF',
  cardSubtextColor: '#7DD3FC',
};

const LIGHT_GALLERY_PALETTE: SpatialThemePalette = {
  id: 'light',
  label: 'Daylight',
  sceneBackground: '#EEF3F9',
  fogColor: '#EEF3F9',
  fogDensity: 0.012,
  ringPrimary: '#3B82F6',
  ringSecondary: '#94A3B8',
  coreWireframe: '#2563EB',
  starColor: '#64748B',
  keyLightColor: '#FFFFFF',
  fillSkyColor: '#93C5FD',
  fillGroundColor: '#CBD5E1',
  rimLightColor: '#60A5FA',
  cardPaletteTop: ['#EAE7E1', '#E4E9EC', '#ECE6E4', '#E6EAE4'],
  cardPaletteBottom: ['#D6CFC4', '#CBD5DC', '#D9CCC7', '#CDD6C9'],
  cardBorderColor: 'rgba(15, 23, 42, 0.14)',
  cardTextColor: '#0F172A',
  cardSubtextColor: '#334155',
};

export function getSpatialThemePalette(theme: SpatialTheme): SpatialThemePalette {
  return theme === 'dark' ? DARK_BLUE_PALETTE : LIGHT_GALLERY_PALETTE;
}

export function getZoomBounds(isMobile: boolean): { min: number; max: number } {
  return {
    min: -GLOBE_RADIUS * 0.72,
    max: isMobile ? 34 : 28,
  };
}

export function clampCameraZoom(z: number, isMobile: boolean): number {
  if (!Number.isFinite(z)) return getCameraPresetZ('orbit', isMobile);
  const { min, max } = getZoomBounds(isMobile);
  return Math.max(min, Math.min(max, z));
}

export function getCameraPresetZ(preset: CameraPreset, isMobile: boolean): number {
  switch (preset) {
    case 'inside':
      return -2.4;
    case 'inspect':
      return isMobile ? 16.5 : 11.8;
    case 'orbit':
    default:
      return isMobile ? 28.8 : 19.8;
  }
}

export function detectActivePreset(z: number, isMobile: boolean): CameraPreset {
  if (z < 2.0) return 'inside';
  const inspectThreshold = isMobile ? 22.0 : 15.2;
  return z <= inspectThreshold ? 'inspect' : 'orbit';
}

export function parseLocationTitle(info: string): string {
  const lines = info.split('\n');
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    return trimmed.startsWith('#') ? trimmed.slice(1).trim() : trimmed;
  }
  return '';
}

export function stepGlobeKinematics(
  state: GlobeKinematicsState,
  options: {
    isDragging: boolean;
    autoOrbit: boolean;
    idleElapsedMs: number;
    dtSeconds: number;
  }
): GlobeKinematicsState {
  const dt = Math.min(Math.max(options.dtSeconds, 0), 0.1);
  const frameScale = dt * 60;

  let nextVx = state.velocityX;
  let nextVy = state.velocityY;

  let nextRx = state.rotationX + nextVx * frameScale;
  const nextRy = state.rotationY + nextVy * frameScale;

  const maxPitch = Math.PI / 2.5;
  nextRx = Math.max(-maxPitch, Math.min(maxPitch, nextRx));

  if (!options.isDragging) {
    const damping = Math.pow(0.92, frameScale);
    nextVx *= damping;
    nextVy *= damping;

    if (options.autoOrbit && options.idleElapsedMs > 1800) {
      nextVy += 0.00016 * frameScale;
    }
  } else {
    const dragDamping = Math.pow(0.3, frameScale);
    nextVx *= dragDamping;
    nextVy *= dragDamping;
  }

  return {
    rotationX: nextRx,
    rotationY: nextRy,
    velocityX: nextVx,
    velocityY: nextVy,
  };
}

export function createDeterministicDemoPortraitDataUrl(): string {
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640" viewBox="0 0 480 640">',
    '<defs>',
    '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0%" stop-color="#0B1F44"/>',
    '<stop offset="55%" stop-color="#173A7A"/>',
    '<stop offset="100%" stop-color="#0A1429"/>',
    '</linearGradient>',
    '<radialGradient id="glow" cx="50%" cy="38%" r="45%">',
    '<stop offset="0%" stop-color="#38BDF8" stop-opacity="0.45"/>',
    '<stop offset="100%" stop-color="#38BDF8" stop-opacity="0"/>',
    '</radialGradient>',
    '</defs>',
    '<rect width="480" height="640" fill="url(#bg)"/>',
    '<rect width="480" height="640" fill="url(#glow)"/>',
    '<circle cx="240" cy="240" r="145" fill="none" stroke="#60A5FA" stroke-opacity="0.32" stroke-width="1.5"/>',
    '<circle cx="240" cy="240" r="112" fill="none" stroke="#93C5FD" stroke-opacity="0.22" stroke-width="1"/>',
    '<circle cx="240" cy="224" r="64" fill="#E2E8F0"/>',
    '<path d="M126 480 C126 376 176 332 240 332 C304 332 354 376 354 480 Z" fill="#CBD5E1"/>',
    '<path d="M188 214 C188 168 292 168 292 214 C280 184 200 184 188 214 Z" fill="#1E293B"/>',
    '<circle cx="218" cy="224" r="4.5" fill="#0F172A"/>',
    '<circle cx="262" cy="224" r="4.5" fill="#0F172A"/>',
    '<path d="M224 252 Q240 264 256 252" fill="none" stroke="#0F172A" stroke-width="3.5" stroke-linecap="round"/>',
    '<text x="240" y="576" text-anchor="middle" fill="#BAE6FD" font-family="system-ui, sans-serif" font-size="16" letter-spacing="4">TRAVELER PORTRAIT</text>',
    '</svg>',
  ].join('');
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
