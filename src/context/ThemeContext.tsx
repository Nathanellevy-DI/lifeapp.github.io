import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DARK_THEME, LIGHT_THEME, type ThemePalette } from '../theme/tokens';
import type { ThemePreference } from '../types/models';

interface ThemeContextValue {
  theme: ThemePalette;
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: LIGHT_THEME,
  preference: 'system',
  setPreference: () => undefined,
});

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export const ThemeProvider: React.FC<{
  preference: ThemePreference;
  onChangePreference: (pref: ThemePreference) => void;
  children: React.ReactNode;
}> = ({ preference, onChangePreference, children }) => {
  const [systemDark, setSystemDark] = useState<boolean>(getSystemDark);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const theme = useMemo<ThemePalette>(() => {
    const useDark = preference === 'dark' || (preference === 'system' && systemDark);
    return useDark ? DARK_THEME : LIGHT_THEME;
  }, [preference, systemDark]);

  // Sync document chrome and Safari theme-color dynamically for iPhone Duo Dynamic Island
  useEffect(() => {
    document.body.style.backgroundColor = theme.bg;
    document.body.style.color = theme.ink;

    const existing = document.querySelectorAll('meta[name="theme-color"]');
    existing.forEach((node) => {
      if (!node.getAttribute('media')) {
        node.setAttribute('content', theme.bg);
      }
    });
    let dynamicMeta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!dynamicMeta) {
      dynamicMeta = document.createElement('meta');
      dynamicMeta.setAttribute('name', 'theme-color');
      document.head.appendChild(dynamicMeta);
    }
    dynamicMeta.setAttribute('content', theme.bg);
  }, [theme]);

  const value = useMemo(
    () => ({
      theme,
      preference,
      setPreference: onChangePreference,
    }),
    [theme, preference, onChangePreference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
