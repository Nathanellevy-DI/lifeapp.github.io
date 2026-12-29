import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';

// Lock iOS Safari against pinch-to-zoom, double-tap zoom, and post-keyboard viewport drift
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const preventGesture = (e: Event) => {
    e.preventDefault();
  };
  document.addEventListener('gesturestart', preventGesture, { passive: false });
  document.addEventListener('gesturechange', preventGesture, { passive: false });
  document.addEventListener('gestureend', preventGesture, { passive: false });
  document.addEventListener(
    'touchmove',
    (e: TouchEvent) => {
      if (e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false },
  );

  // Snap viewport back to (0, 0) whenever an input blurs after iOS software keyboard closes
  document.addEventListener(
    'focusout',
    () => {
      window.scrollTo(0, 0);
    },
    true,
  );
}

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

// Register offline-first service worker in production builds
if (
  import.meta.env.PROD &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Non-fatal if SW registration is unavailable
    });
  });
}
