import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark' | 'system';
type Resolved = 'light' | 'dark';

const STORAGE_KEY = 'inmasys.theme';

function readStored(): Theme {
  if (typeof localStorage === 'undefined') return 'system';
  const value = localStorage.getItem(STORAGE_KEY);
  return value === 'light' || value === 'dark' ? value : 'system';
}

function systemPrefers(): Resolved {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Tema claro / oscuro / sistema.
 *
 * El primer pintado ya viene resuelto por el script inline de index.html; aquí
 * solo se mantiene sincronizada la clase cuando el usuario o el sistema cambian.
 */
export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(readStored);
  const [resolved, setResolved] = useState<Resolved>(() =>
    readStored() === 'system' ? systemPrefers() : (readStored() as Resolved),
  );

  useEffect(() => {
    const apply = () => {
      const next = theme === 'system' ? systemPrefers() : theme;
      setResolved(next);
      document.documentElement.classList.toggle('dark', next === 'dark');
    };

    apply();

    if (theme !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    if (next === 'system') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, next);
  }, []);

  return { theme, resolved, setTheme };
}
