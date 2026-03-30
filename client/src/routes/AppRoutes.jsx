import { AnimatePresence, motion } from 'framer-motion';
import { Suspense } from 'react';
import { useLocation, useRoutes } from 'react-router-dom';
import { pageReveal } from '../components/motion/animations.js';
import SkeletonCard from '../components/loaders/SkeletonCard.jsx';
import { createAdminRoutes } from './AdminRoutes.jsx';
import { createPublicRoutes } from './PublicRoutes.jsx';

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
  const routeTree = [...createPublicRoutes(wrap), ...createAdminRoutes(wrap)];
  const routedElement = useRoutes(routeTree, location);

  return (
    <AnimatePresence mode="wait">
      <motion.div key={location.pathname} className="contents">
        {routedElement}
      </motion.div>
    </AnimatePresence>
  );
}

export default AppRoutes;
