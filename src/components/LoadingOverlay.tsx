import { useEffect } from 'react';
import { motion } from 'motion/react';
import { SpatialTheme } from '../utils/spatial';

export default function LoadingOverlay({
  theme,
  onComplete,
}: {
  theme: SpatialTheme;
  onComplete: () => void;
}) {
  useEffect(() => {
    const timeout = setTimeout(() => {
      onComplete();
    }, 1100);

    return () => clearTimeout(timeout);
  }, [onComplete]);

  return (
    <div
      data-theme={theme}
      className="absolute inset-0 z-40 bg-[#EEF3F9] dark:bg-[#040B1A] flex items-center justify-center pointer-events-none w-full"
    >
      <div className="flex flex-col items-center gap-4 px-6 text-center">
        <div className="w-12 h-12 rounded-full border-2 border-blue-500/25 border-t-blue-500 dark:border-sky-400/25 dark:border-t-sky-400 animate-spin" />
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="text-slate-700 dark:text-blue-100 font-mono text-xs sm:text-sm tracking-wide"
        >
          Building 3D spatial globe...
        </motion.p>
      </div>
    </div>
  );
}
