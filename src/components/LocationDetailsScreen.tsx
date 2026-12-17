import { useState, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import Markdown from 'react-markdown';
import { motion } from 'motion/react';
import { getClientId } from '../data';
import { SpatialTheme } from '../utils/spatial';
import { isApiGenerationBlocked } from './Card';

interface LocationDetailsProps {
  data: { image: string; location: string; info: string };
  theme: SpatialTheme;
  onClose: () => void;
}

const SAFE_MARKDOWN_ELEMENTS: string[] = [
  'h1',
  'h2',
  'h3',
  'p',
  'strong',
  'em',
  'ul',
  'ol',
  'li',
  'br',
];

export default function LocationDetailsScreen({
  data,
  theme,
  onClose,
}: LocationDetailsProps) {
  const info = data.info;
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isVideoLoading, setIsVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [videoErrorMessage, setVideoErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let isMounted = true;
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    let activeObjectUrl: string | null = null;
    const abortController = new AbortController();

    const clearPolling = () => {
      if (pollInterval !== null) {
        clearInterval(pollInterval);
        pollInterval = null;
      }
    };

    const generateVideo = async () => {
      setIsVideoLoading(true);
      setVideoError(false);
      try {
        const response = await fetch('/api/generate-video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-client-id': getClientId() },
          body: JSON.stringify({
            imageBase64: data.image,
            location: data.location,
            prompt: `A beautiful cinematic panning video of ${data.location}`,
          }),
          signal: abortController.signal,
        });

        const contentType = response.headers.get('content-type') || '';
        const parsedResult = contentType.includes('application/json')
          ? await response.json().catch(() => null)
          : null;
        if (!response.ok || !parsedResult) {
          throw new Error(parsedResult?.error || `Video generation failed (${response.status})`);
        }

        const result = parsedResult;
        if (!result?.success || !result?.fileId) {
          throw new Error(result?.error || 'Failed to start video generation');
        }

        const fileId = String(result.fileId);
        let polls = 0;
        let transientErrors = 0;
        const maxPolls = 48;

        pollInterval = setInterval(async () => {
          polls++;
          if (polls > maxPolls || abortController.signal.aborted) {
            clearPolling();
            if (isMounted) {
              setVideoError(true);
              setIsVideoLoading(false);
            }
            return;
          }
          try {
            const statusRes = await fetch('/api/video-status', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-client-id': getClientId() },
              body: JSON.stringify({ fileId }),
              signal: abortController.signal,
            });

            if (statusRes.status >= 400 && statusRes.status < 500 && statusRes.status !== 429) {
              clearPolling();
              if (isMounted) {
                setVideoError(true);
                setIsVideoLoading(false);
              }
              return;
            }

            const statusType = statusRes.headers.get('content-type') || '';
            if (!statusRes.ok || !statusType.includes('application/json')) {
              transientErrors += 1;
              if (transientErrors >= 4) {
                clearPolling();
                if (isMounted) {
                  setVideoError(true);
                  setIsVideoLoading(false);
                }
              }
              return;
            }

            transientErrors = 0;
            const statusResult = await statusRes.json();

            if (statusResult.done && isMounted) {
              clearPolling();
              if (statusResult.state === 'FAILED') {
                setVideoError(true);
              } else {
                const dlRes = await fetch(`/api/video-download?fileId=${encodeURIComponent(fileId)}`, {
                  headers: { 'x-client-id': getClientId() },
                  signal: abortController.signal,
                });
                if (!dlRes.ok) {
                  setVideoError(true);
                } else {
                  const blob = await dlRes.blob();
                  if (!isMounted) return;
                  activeObjectUrl = URL.createObjectURL(blob);
                  setVideoUrl(activeObjectUrl);
                }
              }
              if (isMounted) setIsVideoLoading(false);
            }
          } catch (e) {
            if ((e as any)?.name === 'AbortError' || !isMounted) return;
            transientErrors += 1;
            if (transientErrors >= 4) {
              console.warn('Video status polling stopped after repeated errors:', e);
              clearPolling();
              setVideoError(true);
              setIsVideoLoading(false);
            }
          }
        }, 5000);
      } catch (e) {
        if ((e as any)?.name === 'AbortError' || !isMounted) return;
        const msg = e instanceof Error ? e.message : 'Live video preview unavailable.';
        console.warn('Video generation unavailable for location:', msg);
        setVideoErrorMessage(msg);
        setVideoError(true);
        setIsVideoLoading(false);
      }
    };

    if (
      !isApiGenerationBlocked() &&
      data.image &&
      (data.image.startsWith('data:image/jpeg') ||
        data.image.startsWith('data:image/png') ||
        data.image.startsWith('data:image/webp'))
    ) {
      void generateVideo();
    }

    return () => {
      isMounted = false;
      abortController.abort();
      clearPolling();
      if (activeObjectUrl) URL.revokeObjectURL(activeObjectUrl);
    };
  }, [data.image, data.location]);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={data.location}
      data-theme={theme}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="absolute inset-0 z-50 flex items-center justify-center p-4 sm:p-10"
    >
      {/* Background scrim (solid rgba, no backdrop-filter over WebGL) */}
      <div
        className="absolute inset-0 bg-slate-900/45 dark:bg-[#020612]/75"
        onClick={onClose}
      />

      <motion.div
        initial={{ scale: 0.92, opacity: 0, y: 16 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.92, opacity: 0, y: 16 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white dark:bg-[#081329] border border-slate-200 dark:border-blue-400/25 shadow-2xl flex flex-col md:flex-row w-full max-w-5xl h-full max-h-[760px] relative rounded-2xl z-10 overflow-hidden"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close location details"
          className="absolute top-5 right-5 w-11 h-11 bg-white/95 dark:bg-[#0D1E40] hover:bg-slate-100 dark:hover:bg-[#142B59] transition-colors z-20 border border-slate-200 dark:border-blue-400/30 rounded-full flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
        >
          <X className="w-5 h-5 text-slate-900 dark:text-blue-50" />
        </button>

        <div className="w-full md:w-[45%] h-[34vh] md:h-full bg-slate-100 dark:bg-[#050C1D] flex-shrink-0 relative overflow-hidden">
          {videoUrl ? (
            <video
              src={videoUrl}
              autoPlay
              loop
              muted
              playsInline
              onError={() => {
                setVideoUrl(null);
                setVideoError(true);
              }}
              className="w-full h-full object-cover"
            />
          ) : (
            <>
              <img
                src={data.image}
                alt={data.location}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {videoError && (
                <div className="absolute bottom-4 left-4 right-4 bg-slate-900/85 dark:bg-[#050C1D]/90 border border-slate-700 dark:border-blue-400/25 rounded-lg px-3.5 py-2.5 flex items-center gap-2.5 text-white dark:text-blue-100">
                  <AlertCircle className="w-4 h-4 shrink-0 text-sky-300" />
                  <p className="font-sans text-xs">
                    {videoErrorMessage || 'Live video preview unavailable; displaying captured landmark frame.'}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <div className="w-full flex-1 md:flex-none md:h-full md:w-[55%] flex flex-col p-6 sm:p-8 md:p-12 overflow-y-auto bg-white dark:bg-[#081329]">
          <div className="my-auto font-sans text-slate-600 dark:text-blue-100/85 text-base md:text-lg space-y-5 [&>h1]:font-display [&>h1]:text-2xl [&>h1]:sm:text-3xl [&>h1]:md:text-4xl [&>h1]:font-bold [&>h1]:tracking-tight [&>h1]:text-slate-900 [&>h1]:dark:text-white [&>h1]:pr-12 [&>h1]:mb-4 [&>h1]:leading-tight [&>h1]:break-words [&>h1]:text-balance [&>p]:leading-relaxed [&>p]:mb-3">
            <Markdown allowedElements={SAFE_MARKDOWN_ELEMENTS} unwrapDisallowed>
              {info.split('\n').find((l) => l.trim().startsWith('#')) || `# ${data.location}`}
            </Markdown>

            {videoUrl || !isVideoLoading ? (
              <Markdown allowedElements={SAFE_MARKDOWN_ELEMENTS} unwrapDisallowed>
                {info
                  .split('\n')
                  .filter((l) => !l.trim().startsWith('#'))
                  .join('\n')}
              </Markdown>
            ) : (
              <div className="space-y-4 w-full flex flex-col justify-center mt-4" aria-label="Loading video preview">
                <div className="h-4 bg-slate-200 dark:bg-blue-900/40 w-full rounded-sm" />
                <div className="h-4 bg-slate-200 dark:bg-blue-900/40 w-11/12 rounded-sm" />
                <div className="h-4 bg-slate-200 dark:bg-blue-900/40 w-10/12 rounded-sm" />
                <div className="h-4 bg-slate-200 dark:bg-blue-900/40 w-9/12 rounded-sm" />
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
