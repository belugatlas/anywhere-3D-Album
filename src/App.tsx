import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import GalleryGlobe from './components/GalleryGlobe';
import IntroScreen from './components/IntroScreen';
import LocationDetailsScreen from './components/LocationDetailsScreen';
import LoadingOverlay from './components/LoadingOverlay';
import {
  SpatialTheme,
  createDeterministicDemoPortraitDataUrl,
} from './utils/spatial';

function getInitialTheme(): SpatialTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem('anywhere_spatial_theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'dark';
}

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export default function App() {
  const [theme, setTheme] = useState<SpatialTheme>(getInitialTheme);
  const [userPhoto, setUserPhoto] = useState<string | null>(() =>
    shouldAutostart() ? createDeterministicDemoPortraitDataUrl() : null
  );
  const [selectedCard, setSelectedCard] = useState<{
    image: string;
    location: string;
    info: string;
  } | null>(null);
  const [isLoadingGlobe, setIsLoadingGlobe] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('anywhere_spatial_theme', theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <div
      data-theme={theme}
      className="w-full h-full relative bg-[#EEF3F9] dark:bg-[#040B1A] overflow-hidden"
    >
      {!userPhoto ? (
        <div className="absolute inset-0 z-50">
          <IntroScreen
            theme={theme}
            onToggleTheme={toggleTheme}
            onStart={(photo) => {
              setUserPhoto(photo);
              setIsLoadingGlobe(true);
            }}
          />
        </div>
      ) : (
        <>
          <AnimatePresence>
            {isLoadingGlobe && (
              <motion.div
                key="loading-overlay"
                className="absolute inset-0 z-40"
                exit={{ opacity: 0 }}
                transition={{ duration: 0.6, ease: 'easeInOut' }}
              >
                <LoadingOverlay
                  theme={theme}
                  onComplete={() => setIsLoadingGlobe(false)}
                />
              </motion.div>
            )}
          </AnimatePresence>

          <motion.div
            initial={{ scale: 1, opacity: 0 }}
            animate={
              isLoadingGlobe
                ? { scale: 1, opacity: 0 }
                : { scale: selectedCard ? 0.9 : 1, opacity: selectedCard ? 0.35 : 1 }
            }
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute inset-0 ${selectedCard ? 'pointer-events-none' : ''}`}
          >
            <GalleryGlobe
              userPhoto={userPhoto}
              theme={theme}
              onToggleTheme={toggleTheme}
              onStartOver={() => {
                setSelectedCard(null);
                setUserPhoto(null);
              }}
              onSelect={(img, loc, info) =>
                setSelectedCard({ image: img, location: loc, info })
              }
            />
          </motion.div>

          <AnimatePresence>
            {selectedCard && (
              <LocationDetailsScreen
                key="location-details"
                data={selectedCard}
                theme={theme}
                onClose={() => setSelectedCard(null)}
              />
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  );
}
