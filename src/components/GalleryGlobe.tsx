import { Suspense, useRef, useEffect, useState, useCallback } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Compass,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import Globe from './Globe';
import {
  SpatialArmillaryShell,
  SpatialEnvironment,
  SoftwareGlPacer,
} from './SpatialSceneEnv';
import {
  CameraPreset,
  SpatialTheme,
  clampCameraZoom,
  detectActivePreset,
  getCameraPresetZ,
  parseLocationTitle,
} from '../utils/spatial';
import { isSoftwareGl } from '../utils/webgl';

const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
const DEFAULT_CAMERA_Z = getCameraPresetZ('orbit', isMobile);

function CameraController({
  targetZ,
  onZoomChange,
}: {
  targetZ: React.MutableRefObject<number>;
  onZoomChange: (z: number) => void;
}) {
  const { invalidate } = useThree();
  const lastReportedRef = useRef<number>(DEFAULT_CAMERA_Z);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const nextZ = THREE.MathUtils.damp(state.camera.position.z, targetZ.current, 6.5, dt);
    state.camera.position.z = nextZ;

    if (Math.abs(nextZ - targetZ.current) > 0.02) {
      invalidate();
    }
    if (Math.abs(nextZ - lastReportedRef.current) > 0.12) {
      lastReportedRef.current = nextZ;
      onZoomChange(nextZ);
    }
  });

  return null;
}

interface GalleryGlobeProps {
  userPhoto: string;
  theme: SpatialTheme;
  onToggleTheme: () => void;
  onStartOver: () => void;
  onSelect: (image: string, location: string, info: string) => void;
}

export default function GalleryGlobe({
  userPhoto,
  theme,
  onToggleTheme,
  onStartOver,
  onSelect,
}: GalleryGlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const targetZ = useRef(DEFAULT_CAMERA_Z);
  const rotationState = useRef({ x: 0, y: 0 });
  const velocityState = useRef({ x: 0, y: 0.002 });
  const isDragging = useRef(false);
  const dragDistanceRef = useRef(0);
  const lastMouse = useRef({ x: 0, y: 0 });
  const lastInteractionTime = useRef(Date.now() - 3000);
  const pointerPos = useRef({ x: 0, y: 0 });

  const [isMouseDown, setIsMouseDown] = useState(false);
  const [tooltipInfo, setTooltipInfo] = useState<string | null>(null);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cameraZDisplay, setCameraZDisplay] = useState(DEFAULT_CAMERA_Z);
  const [contextLost, setContextLost] = useState(false);
  const [quotaNotice, setQuotaNotice] = useState<string | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const activePreset = detectActivePreset(cameraZDisplay, isMobile);

  const applyZoom = useCallback((nextZ: number) => {
    const clamped = clampCameraZoom(nextZ, isMobile);
    targetZ.current = clamped;
    setCameraZDisplay(clamped);
    lastInteractionTime.current = Date.now();
  }, []);

  const handleSelectPreset = useCallback(
    (preset: CameraPreset) => {
      applyZoom(getCameraPresetZ(preset, isMobile));
    },
    [applyZoom]
  );

  const handleResetView = useCallback(() => {
    rotationState.current = { x: 0, y: 0 };
    velocityState.current = { x: 0, y: 0.0015 };
    applyZoom(getCameraPresetZ('orbit', isMobile));
  }, [applyZoom]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === '+' || e.key === '=') {
        applyZoom(targetZ.current - 2.2);
      } else if (e.key === '-' || e.key === '_') {
        applyZoom(targetZ.current + 2.2);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [applyZoom]);

  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      lastInteractionTime.current = Date.now();
      const next = clampCameraZoom(targetZ.current + e.deltaY * 0.015, isMobile);
      targetZ.current = next;
      setCameraZDisplay(next);
    };

    const container = containerRef.current;
    if (container) {
      container.addEventListener('wheel', handleWheel, { passive: false });
    }
    return () => {
      if (container) {
        container.removeEventListener('wheel', handleWheel);
      }
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    isDragging.current = true;
    dragDistanceRef.current = 0;
    setIsMouseDown(true);
    lastMouse.current = { x: e.clientX, y: e.clientY };
    lastInteractionTime.current = Date.now();
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    pointerPos.current = { x: e.clientX, y: e.clientY };
    if (tooltipRef.current) {
      tooltipRef.current.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 16}px)`;
    }

    if (!isDragging.current) return;

    const deltaX = e.clientX - lastMouse.current.x;
    const deltaY = e.clientY - lastMouse.current.y;
    dragDistanceRef.current += Math.hypot(deltaX, deltaY);
    lastMouse.current = { x: e.clientX, y: e.clientY };

    velocityState.current.y += deltaX * 0.005;
    velocityState.current.x += deltaY * 0.005;

    lastInteractionTime.current = Date.now();
  };

  const handlePointerUp = () => {
    isDragging.current = false;
    setIsMouseDown(false);
    lastInteractionTime.current = Date.now();
  };

  const handleCardSelect = useCallback(
    (img: string, loc: string, info: string) => {
      if (dragDistanceRef.current < 8) {
        onSelect(img, loc, info);
      }
    },
    [onSelect]
  );

  return (
    <div
      data-testid="spatial-globe-viewport"
      data-theme={theme}
      data-preset={activePreset}
      className="w-full h-full relative select-none overflow-hidden bg-[#EEF3F9] dark:bg-[#040B1A]"
    >
      {/* Interactive 3D Canvas Stage */}
      <div
        ref={containerRef}
        className={`w-full h-full ${isMouseDown ? 'cursor-grabbing' : 'cursor-grab'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      >
        {contextLost ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center text-slate-900 dark:text-blue-100">
            <p className="text-base font-medium mb-4">3D viewport paused to conserve graphics memory.</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors"
            >
              Restore 3D View
            </button>
          </div>
        ) : (
          <Canvas
            dpr={isSoftwareGl ? 1 : [1, 2]}
            frameloop={isSoftwareGl ? 'demand' : 'always'}
            gl={{
              antialias: !isSoftwareGl,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.1,
            }}
            camera={{ position: [0, 0, DEFAULT_CAMERA_Z], fov: 45, near: 0.1, far: 140 }}
            onCreated={({ gl }) => {
              const canvas = gl.domElement;
              canvas.addEventListener(
                'webglcontextlost',
                (event) => {
                  event.preventDefault();
                  setContextLost(true);
                },
                false
              );
              canvas.addEventListener(
                'webglcontextrestored',
                () => {
                  setContextLost(false);
                },
                false
              );
            }}
          >
            <SpatialEnvironment theme={theme} />
            <CameraController targetZ={targetZ} onZoomChange={setCameraZDisplay} />
            <SoftwareGlPacer active={autoOrbit} />
            <Suspense fallback={null}>
              <SpatialArmillaryShell theme={theme} autoOrbit={autoOrbit} />
              <Globe
                userPhoto={userPhoto}
                theme={theme}
                autoOrbit={autoOrbit}
                rotationState={rotationState}
                velocityState={velocityState}
                isDragging={isDragging}
                lastInteraction={lastInteractionTime}
                onSelect={handleCardSelect}
                onHover={(info) => setTooltipInfo(parseLocationTitle(info))}
                onHoverOut={() => setTooltipInfo(null)}
                onQuotaNotice={(msg) => setQuotaNotice((prev) => prev || msg)}
              />
            </Suspense>
          </Canvas>
        )}
      </div>

      {/* Minimal Top Bar Overlay (Solid/RGBA surfaces, zero backdrop-filter over WebGL) */}
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div className="pointer-events-auto flex items-center gap-4 min-w-0">
          <span className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-blue-50 whitespace-nowrap shrink-0">
            anywhere
          </span>
          <span className="hidden sm:inline-block h-4 w-px bg-slate-300 dark:bg-blue-400/25" aria-hidden="true" />
          <span className="hidden sm:inline-block font-mono text-xs tabular-nums text-slate-600 dark:text-blue-200/80 whitespace-nowrap shrink-0">
            {activePreset === 'inside'
              ? 'Core Interior'
              : activePreset === 'inspect'
              ? 'Close Orbit'
              : 'Outer Sphere'}{' '}
            · {Math.abs(cameraZDisplay).toFixed(1)}m
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Daylight mode' : 'Switch to Dark Blue mode'}
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border border-slate-300/80 dark:border-blue-400/25 bg-white/95 dark:bg-[#0A1630]/95 text-slate-800 dark:text-blue-100 hover:bg-slate-50 dark:hover:bg-[#112247] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-sky-300" /> : <Moon className="w-4 h-4 text-blue-600" />}
            <span>{theme === 'dark' ? 'Daylight' : 'Dark Blue'}</span>
          </button>

          <button
            type="button"
            onClick={onStartOver}
            className="inline-flex items-center min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border border-slate-300/80 dark:border-blue-400/25 bg-white/95 dark:bg-[#0A1630]/95 text-slate-800 dark:text-blue-100 hover:bg-slate-50 dark:hover:bg-[#112247] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            Start Over
          </button>
        </div>
      </header>

      {/* Quota / Billing Notice Banner (only shown when Gemini API reports quota/paid-key error) */}
      {quotaNotice && (
        <div
          role="status"
          className="pointer-events-auto absolute top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 max-w-[92vw] sm:max-w-xl px-4 py-2.5 rounded-xl border border-amber-500/35 bg-white/95 dark:bg-[#0B1834]/95 text-slate-800 dark:text-blue-100 shadow-lg text-xs"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-500 dark:text-amber-300" />
          <span className="leading-snug">{quotaNotice}</span>
          <button
            type="button"
            onClick={() => setQuotaNotice(null)}
            aria-label="Dismiss notice"
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:text-blue-200 dark:hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Collapsible Bottom Spatial Control Dock */}
      <div className="pointer-events-none absolute bottom-4 left-0 right-0 z-20 flex flex-col items-center px-3">
        <button
          type="button"
          onClick={() => setDockCollapsed((prev) => !prev)}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Show spatial controls' : 'Hide spatial controls'}
          className="pointer-events-auto mb-2 inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap border border-slate-300/80 dark:border-blue-400/25 bg-white/95 dark:bg-[#0A1630]/95 text-slate-700 dark:text-blue-100 hover:bg-slate-50 dark:hover:bg-[#112247] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <nav
            aria-label="3D spatial camera controls"
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 sm:gap-3 px-3 py-2.5 rounded-xl border border-slate-300/80 dark:border-blue-400/25 bg-white/95 dark:bg-[#09152E]/95 shadow-2xl max-w-[94vw]"
          >
            {/* Camera Presets */}
            <div
              role="group"
              aria-label="Camera depth presets"
              className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#050C1D] border border-slate-200 dark:border-blue-400/15"
            >
              {(
                [
                  { id: 'orbit', label: 'Orbit View' },
                  { id: 'inspect', label: 'Close' },
                  { id: 'inside', label: 'Inside Core' },
                ] as const
              ).map((item) => {
                const isActive = activePreset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPreset(item.id)}
                    aria-pressed={isActive}
                    className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-500 ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-700 dark:text-blue-200/80 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <span className="hidden sm:inline-block h-6 w-px bg-slate-200 dark:bg-blue-400/20" aria-hidden="true" />

            {/* Zoom Stepper */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyZoom(targetZ.current + 2.5)}
                aria-label="Zoom out"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-blue-400/20 bg-slate-50 dark:bg-[#0D1D3F] text-slate-800 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-[#142A59] transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-blue-200 px-1.5 min-w-[52px] text-center">
                {cameraZDisplay.toFixed(1)}m
              </span>
              <button
                type="button"
                onClick={() => applyZoom(targetZ.current - 2.5)}
                aria-label="Zoom in"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-blue-400/20 bg-slate-50 dark:bg-[#0D1D3F] text-slate-800 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-[#142A59] transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <span className="hidden sm:inline-block h-6 w-px bg-slate-200 dark:bg-blue-400/20" aria-hidden="true" />

            {/* Auto-Orbit & Reset */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoOrbit((prev) => !prev)}
                aria-pressed={autoOrbit}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border border-slate-200 dark:border-blue-400/20 bg-slate-50 dark:bg-[#0D1D3F] text-slate-800 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-[#142A59] transition-colors"
              >
                {autoOrbit ? <Pause className="w-3.5 h-3.5 text-sky-400" /> : <Play className="w-3.5 h-3.5 text-sky-400" />}
                <span>{autoOrbit ? 'Pause Spin' : 'Auto Orbit'}</span>
              </button>

              <button
                type="button"
                onClick={handleResetView}
                aria-label="Reset sphere orientation"
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border border-slate-200 dark:border-blue-400/20 bg-slate-50 dark:bg-[#0D1D3F] text-slate-800 dark:text-blue-100 hover:bg-slate-100 dark:hover:bg-[#142A59] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            </div>

            <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-blue-200/70 pl-1 whitespace-nowrap">
              <Compass className="w-3.5 h-3.5 text-blue-500 dark:text-sky-400" />
              <span>Drag to orbit · Scroll to dive</span>
            </span>
          </nav>
        )}
      </div>

      {/* Hover Tooltip Overlay */}
      {tooltipInfo && (
        <div
          ref={tooltipRef}
          className="pointer-events-none fixed top-0 left-0 z-50 bg-slate-900 dark:bg-[#0B1C3E] text-white dark:text-blue-50 border border-slate-700 dark:border-blue-400/35 px-3.5 py-2 rounded-lg font-sans text-sm font-medium whitespace-nowrap shadow-xl"
          style={{
            willChange: 'transform',
            transform: `translate(${pointerPos.current.x + 16}px, ${pointerPos.current.y + 16}px)`,
          }}
        >
          {tooltipInfo}
        </div>
      )}
    </div>
  );
}
