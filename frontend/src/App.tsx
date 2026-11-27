import { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Navbar from './components/Navbar.js';
import Footer from './components/Footer.js';
import ScrollToTop from './components/ScrollToTop.js';
import ColdStartScreen from './components/ColdStartScreen.js';
import SmoothScroll from './components/SmoothScroll.js';
import CuratorialLoader from './components/CuratorialLoader.js';
import { wakePing } from './services/api.js';

// Route-level code splitting with React.lazy
const Home = lazy(() => import('./pages/Home.js'));
const Browse = lazy(() => import('./pages/Browse.js'));
const SpeciesDetail = lazy(() => import('./pages/SpeciesDetail.js'));
const TimeMap = lazy(() => import('./pages/TimeMap.js'));
const FieldNotebook = lazy(() => import('./pages/FieldNotebook.js'));
const CaliperRunway = lazy(() => import('./pages/CaliperRunway.js'));
const PaleoChallenge = lazy(() => import('./pages/PaleoChallenge.js'));
const Cladogram = lazy(() => import('./pages/Cladogram.js'));
const Extinctions = lazy(() => import('./pages/Extinctions.js'));
const NotFound = lazy(() => import('./pages/NotFound.js'));

export default function App() {
  const isForcedColdStart = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('coldstart') === 'true';
  const isAlreadyWoken = typeof window !== 'undefined' && sessionStorage.getItem('prehistorica_woken') === 'true';

  // If already confirmed awake in this session and not forced, bypass cold-start preloader blocking
  const [showColdStart, setShowColdStart] = useState(() => isForcedColdStart || !isAlreadyWoken);
  const [isWaking, setIsWaking] = useState(() => isForcedColdStart || !isAlreadyWoken);
  const [backendReady, setBackendReady] = useState(() => isForcedColdStart || isAlreadyWoken);
  const [isNavbarLogoVisible, setIsNavbarLogoVisible] = useState(() => isAlreadyWoken && !isForcedColdStart);
  const [retryTrigger, setRetryTrigger] = useState(0);

  useEffect(() => {
    if (isForcedColdStart) {
      setBackendReady(true);
      const timer = setTimeout(() => {
        setIsWaking(false);
      }, 30000);
      return () => clearTimeout(timer);
    }
    wakePing();

    const rawApiUrl = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000/api' : 'https://prehistorica.onrender.com/api');
    const cleanApiUrl = rawApiUrl.replace(/\/$/, '');
    const apiBase = cleanApiUrl.endsWith('/api') ? cleanApiUrl : `${cleanApiUrl}/api`;

    let isDone = false;
    let pollTimeout: ReturnType<typeof setTimeout> | null = null;

    // Minimum display threshold (1.2s for first visit) so cinematic intro renders smoothly without feeling sluggish
    const minDisplayPromise = isAlreadyWoken
      ? Promise.resolve()
      : new Promise((resolve) => setTimeout(resolve, 1200));

    // Active health handshake: keep cold start screen active until backend responds 200 OK
    const checkHealth = async () => {
      if (isDone) return;
      const controller = new AbortController();
      // Allow generous 12s timeout for cloud container cold start spin-up
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      try {
        const res = await fetch(`${apiBase}/health`, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (res.ok && !isDone) {
          // Backend is confirmed online! Wait for the minimum display threshold before opening galleries
          await minDisplayPromise;
          if (!isDone) {
            isDone = true;
            if (pollTimeout) clearTimeout(pollTimeout);
            try {
              sessionStorage.setItem('prehistorica_woken', 'true');
            } catch {}
            setBackendReady(true);
            setIsWaking(false);
          }
          return;
        }
      } catch {
        clearTimeout(timeoutId);
      }

      // If not yet online and not cancelled, keep polling every 2s
      if (!isDone) {
        pollTimeout = setTimeout(checkHealth, 2000);
      }
    };

    checkHealth();

    return () => {
      isDone = true;
      if (pollTimeout) clearTimeout(pollTimeout);
    };
  }, [isForcedColdStart, isAlreadyWoken, retryTrigger]);

  return (
    <Router>
      <SmoothScroll>
        <AnimatePresence>
          {(showColdStart || isForcedColdStart) && (
            <ColdStartScreen
              isWaking={isWaking}
              simulateDurationSeconds={isForcedColdStart ? 30 : 22}
              onRetryHealth={() => setRetryTrigger((c) => c + 1)}
              onLogoDock={() => setIsNavbarLogoVisible(true)}
              onWakeComplete={() => {
                try {
                  sessionStorage.setItem('prehistorica_woken', 'true');
                } catch {}
                setIsNavbarLogoVisible(true);
                setShowColdStart(false);
                window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
                document.documentElement.scrollTop = 0;
                document.body.scrollTop = 0;
              }}
            />
          )}
        </AnimatePresence>

        <Navbar isLogoVisible={isNavbarLogoVisible} />
        <main className="flex-grow max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 pt-4 pb-8 sm:pt-6 sm:pb-12">
          {backendReady ? (
            <Suspense
              fallback={
                <div className="min-h-[60vh] flex items-center justify-center">
                  <CuratorialLoader variant="amber" label="Loading Museum Exhibit..." />
                </div>
              }
            >
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/browse" element={<Browse />} />
                <Route path="/species/:id" element={<SpeciesDetail />} />
                <Route path="/map" element={<TimeMap />} />
                <Route path="/cladogram" element={<Cladogram />} />
                <Route path="/tree" element={<Cladogram />} />
                <Route path="/runway" element={<CaliperRunway />} />
                <Route path="/notebook" element={<FieldNotebook />} />
                <Route path="/challenge" element={<PaleoChallenge />} />
                <Route path="/extinctions" element={<Extinctions />} />
                <Route path="/extinction" element={<Extinctions />} />
                <Route path="/404" element={<NotFound />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          ) : (
            <div className="min-h-[60vh]" />
          )}
        </main>
        <Footer />
        <ScrollToTop />
      </SmoothScroll>
    </Router>
  );
}
