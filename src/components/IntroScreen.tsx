import { Camera, Upload, ArrowRight, Sparkles, Sun, Moon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SpatialTheme, createDeterministicDemoPortraitDataUrl } from '../utils/spatial';

interface IntroScreenProps {
  theme: SpatialTheme;
  onToggleTheme: () => void;
  onStart: (photoBase64: string) => void;
}

const MAX_UPLOAD_DIMENSION = 1024;

function compressImageDataUrl(rawDataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const srcW = img.naturalWidth || img.width || 1;
      const srcH = img.naturalHeight || img.height || 1;
      const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(srcW, srcH));
      const dstW = Math.max(1, Math.round(srcW * scale));
      const dstH = Math.max(1, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = dstW;
      canvas.height = dstH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, dstW, dstH);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export default function IntroScreen({ theme, onToggleTheme, onStart }: IntroScreenProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const isMountedRef = useRef(true);
  const cameraReqIdRef = useRef(0);
  const [useCamera, setUseCamera] = useState(false);

  const releaseActiveStream = () => {
    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((track) => track.stop());
      activeStreamRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      cameraReqIdRef.current += 1;
      releaseActiveStream();
    };
  }, []);

  const startCamera = async () => {
    const reqId = ++cameraReqIdRef.current;
    try {
      releaseActiveStream();
      setUseCamera(true);
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      if (
        !isMountedRef.current ||
        reqId !== cameraReqIdRef.current ||
        !videoRef.current
      ) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      activeStreamRef.current = stream;
      videoRef.current.srcObject = stream;
      void videoRef.current.play().catch(() => {});
    } catch (e) {
      console.warn('Camera access unavailable:', e);
      if (isMountedRef.current && reqId === cameraReqIdRef.current) {
        setUseCamera(false);
      }
    }
  };

  const takePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const srcW = videoRef.current.videoWidth || 640;
      const srcH = videoRef.current.videoHeight || 480;
      const scale = Math.min(1, MAX_UPLOAD_DIMENSION / Math.max(srcW, srcH));
      const w = Math.max(1, Math.round(srcW * scale));
      const h = Math.max(1, Math.round(srcH * scale));
      canvasRef.current.width = w;
      canvasRef.current.height = h;
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, w, h);
        const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.85);
        setPreviewUrl(dataUrl);
        stopCamera();
      }
    }
  };

  const stopCamera = () => {
    cameraReqIdRef.current += 1;
    releaseActiveStream();
    setUseCamera(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const raw = event.target?.result;
        if (typeof raw === 'string') {
          const compressed = await compressImageDataUrl(raw);
          setPreviewUrl(compressed);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUseDemoPortrait = () => {
    const svgUrl = createDeterministicDemoPortraitDataUrl();
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 640;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, 480, 640);
        setPreviewUrl(canvas.toDataURL('image/jpeg', 0.88));
      } else {
        setPreviewUrl(svgUrl);
      }
    };
    img.onerror = () => setPreviewUrl(svgUrl);
    img.src = svgUrl;
  };

  return (
    <div
      data-testid="intro-screen"
      data-theme={theme}
      className="relative w-full h-full overflow-y-auto bg-[#EEF3F9] dark:bg-[#040B1A] text-slate-900 dark:text-blue-50 flex flex-col"
    >
      {/* Spatial 3D Orbital Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              theme === 'dark'
                ? 'radial-gradient(circle at 50% 42%, rgba(29, 78, 216, 0.28) 0%, rgba(10, 25, 58, 0.45) 38%, rgba(4, 11, 26, 1) 78%)'
                : 'radial-gradient(circle at 50% 42%, rgba(59, 130, 246, 0.14) 0%, rgba(226, 236, 249, 0.7) 45%, rgba(238, 243, 249, 1) 80%)',
          }}
        />
        {/* Perspective Spatial Grid Plane */}
        <div
          className="absolute inset-x-0 bottom-0 h-[48vh] opacity-35 dark:opacity-50"
          style={{
            backgroundImage:
              theme === 'dark'
                ? 'linear-gradient(to right, rgba(56, 189, 248, 0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.16) 1px, transparent 1px)'
                : 'linear-gradient(to right, rgba(37, 99, 235, 0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(37, 99, 235, 0.12) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            transform: 'perspective(540px) rotateX(62deg) scale(1.8)',
            transformOrigin: '50% 100%',
            maskImage: 'linear-gradient(to top, rgba(0,0,0,0.9), transparent 85%)',
          }}
        />
        {/* Concentric Orbital SVG Geometry */}
        <svg
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[920px] h-[920px] opacity-35 dark:opacity-45"
          viewBox="0 0 800 800"
          fill="none"
        >
          <ellipse
            cx="400"
            cy="400"
            rx="340"
            ry="138"
            transform="rotate(-18 400 400)"
            stroke={theme === 'dark' ? '#38BDF8' : '#2563EB'}
            strokeWidth="1"
            strokeOpacity="0.45"
          />
          <ellipse
            cx="400"
            cy="400"
            rx="290"
            ry="290"
            stroke={theme === 'dark' ? '#60A5FA' : '#64748B'}
            strokeWidth="1"
            strokeDasharray="4 8"
            strokeOpacity="0.35"
          />
          <ellipse
            cx="400"
            cy="400"
            rx="355"
            ry="120"
            transform="rotate(24 400 400)"
            stroke={theme === 'dark' ? '#3B82F6' : '#3B82F6'}
            strokeWidth="1"
            strokeOpacity="0.35"
          />
        </svg>
      </div>

      {/* Clean Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-6 px-6 py-5 sm:px-10 max-w-6xl w-full mx-auto">
        <span className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-blue-50 whitespace-nowrap shrink-0">
          anywhere
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to Daylight mode' : 'Switch to Dark Blue mode'}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border border-slate-300/80 dark:border-blue-400/25 bg-white/90 dark:bg-[#0A1630]/90 text-slate-800 dark:text-blue-100 hover:bg-slate-50 dark:hover:bg-[#112247] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-sky-300" /> : <Moon className="w-4 h-4 text-blue-600" />}
          <span>{theme === 'dark' ? 'Daylight Mode' : 'Dark Blue Mode'}</span>
        </button>
      </header>

      {/* Main Centered Spatial Stage */}
      <main className="relative z-10 flex-grow flex items-center justify-center px-5 py-6 sm:py-10">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Editorial Spatial Pitch */}
          <div className={`lg:col-span-6 text-left ${useCamera ? 'hidden lg:block' : ''}`}>
            <p className="text-xs font-mono tracking-wider text-blue-600 dark:text-sky-300 mb-3">
              3D Spherical Gallery · 48 Global Landmarks
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08] text-balance mb-4">
              Step inside a 3D world around you.
            </h1>
            <p className="text-base text-slate-600 dark:text-blue-100/80 leading-relaxed max-w-md mb-6">
              Add a portrait or try the sample traveler to populate an orbital sphere you can spin, dive inside, and inspect in spatial 3D.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-blue-200/70">
              <span>Drag to orbit</span>
              <span aria-hidden="true">·</span>
              <span>Scroll to enter core</span>
              <span aria-hidden="true">·</span>
              <span>Select any landmark</span>
            </div>
          </div>

          {/* Right Spatial Action Surface (Single-elevation card, no nested cards) */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto lg:max-w-none bg-white/95 dark:bg-[#081329]/95 border border-slate-200 dark:border-blue-400/25 rounded-2xl p-6 sm:p-8 shadow-2xl">
            {!previewUrl && !useCamera && (
              <div className="flex flex-col gap-3.5 w-full">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">
                  Choose a portrait to launch
                </h2>

                <button
                  type="button"
                  onClick={handleUseDemoPortrait}
                  className="flex items-center justify-center gap-2.5 w-full min-h-[48px] py-3 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Use Sample Portrait</span>
                </button>

                <button
                  type="button"
                  onClick={startCamera}
                  className="flex items-center justify-center gap-2.5 w-full min-h-[48px] py-3 px-5 rounded-xl border border-slate-300 dark:border-blue-400/25 bg-slate-50 dark:bg-[#0D1E40] hover:bg-slate-100 dark:hover:bg-[#132956] text-slate-900 dark:text-blue-50 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                >
                  <Camera className="w-4 h-4 shrink-0 text-blue-600 dark:text-sky-300" />
                  <span>Take a Photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-2.5 w-full min-h-[48px] py-3 px-5 rounded-xl border border-slate-300 dark:border-blue-400/25 bg-slate-50 dark:bg-[#0D1E40] hover:bg-slate-100 dark:hover:bg-[#132956] text-slate-900 dark:text-blue-50 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                >
                  <Upload className="w-4 h-4 shrink-0 text-blue-600 dark:text-sky-300" />
                  <span>Upload a Photo</span>
                </button>

                <input
                  type="file"
                  accept="image/*"
                  aria-label="Upload portrait photo"
                  className="hidden"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                />

                <p className="mt-3 text-[11px] leading-relaxed text-slate-500 dark:text-blue-200/65 text-left">
                  By continuing, you confirm you have rights to any uploaded photo and agree to the{' '}
                  <a
                    href="https://policies.google.com/terms/generative-ai/use-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-slate-800 dark:hover:text-blue-100 transition-colors"
                  >
                    Prohibited Use Policy
                  </a>{' '}
                  and{' '}
                  <a
                    href="https://ai.google.dev/gemini-api/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-slate-800 dark:hover:text-blue-100 transition-colors"
                  >
                    service terms
                  </a>
                  .
                </p>
              </div>
            )}

            {useCamera && !previewUrl && (
              <div className="flex flex-col items-center gap-4 w-full">
                <div className="relative w-full aspect-[3/4] max-h-[46vh] bg-slate-900 border border-slate-300 dark:border-blue-400/30 rounded-xl overflow-hidden">
                  <video ref={videoRef} className="object-cover w-full h-full" playsInline muted />
                </div>
                <button
                  type="button"
                  onClick={takePhoto}
                  className="flex items-center justify-center gap-2.5 w-full min-h-[48px] py-3 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capture Photo</span>
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-600 dark:text-blue-200 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  Cancel
                </button>
              </div>
            )}

            {previewUrl && (
              <div className="flex flex-col items-center gap-5 w-full">
                <div className="w-44 aspect-[3/4] border border-slate-300 dark:border-blue-400/35 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#050C1D]">
                  <img
                    src={previewUrl}
                    alt="Selected portrait preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => onStart(previewUrl)}
                  className="flex items-center justify-center gap-2.5 w-full min-h-[48px] py-3 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
                >
                  <span>Enter 3D Sphere</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewUrl(null)}
                  className="min-h-[40px] px-4 py-2 text-xs font-medium text-slate-600 dark:text-blue-200 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  Choose another photo
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
