import { AnimatePresence, motion } from 'framer-motion';
import { Suspense } from 'react';
import { Routes, useLocation } from 'react-router-dom';
import { pageReveal } from '../components/motion/animations.js';
import SkeletonCard from '../components/loaders/SkeletonCard.jsx';
import AdminRoutes from './AdminRoutes.jsx';
import PublicRoutes from './PublicRoutes.jsx';

function PageLoadingFallback() {
  return (
    <div
      className="grid grid-cols-1 gap-4 py-4 sm:grid-cols-2 lg:grid-cols-3"
      role="status"
      aria-live="polite"
      aria-label="Loading page content"
    >
      {Array.from({ length: 3 }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
      <span className="sr-only">Loading, please wait…</span>
    </div>
  );
}

function AnimatedPage({ children }) {
  return (
    <motion.div initial={pageReveal.initial} animate={pageReveal.animate} exit={{ opacity: 0, y: -14 }}>
      <Suspense
        fallback={
          <PageLoadingFallback />
        }
      >
        {children}
      </Suspense>
    </motion.div>
  );
}

function AppRoutes() {
  const location = useLocation();
  const wrap = (element) => <AnimatedPage>{element}</AnimatedPage>;

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <PublicRoutes wrap={wrap} />
        <AdminRoutes wrap={wrap} />
      </Routes>
    </AnimatePresence>
  );
}

export default AppRoutes;
