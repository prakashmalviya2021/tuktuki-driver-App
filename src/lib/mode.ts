import { useCallback, useEffect, useState } from 'react';
export type AppMode = 'rider' | 'driver';
const KEY = 'tuktuki-mode';
// Only a screen preference; the server still checks the driver role on every driver action.
export function useAppMode(isDriver: boolean | undefined) {
  const [mode, setModeState] = useState<AppMode>('rider');
  useEffect(() => { if (isDriver === undefined) return; const s = localStorage.getItem(KEY); setModeState(isDriver && s !== 'rider' ? 'driver' : 'rider'); }, [isDriver]);
  const setMode = useCallback((m: AppMode) => { localStorage.setItem(KEY, m); setModeState(m); window.dispatchEvent(new Event('tuktuki-mode')); }, []);
  useEffect(() => { const h = () => { const s = localStorage.getItem(KEY); if (isDriver) setModeState(s === 'rider' ? 'rider' : 'driver'); }; window.addEventListener('tuktuki-mode', h); return () => window.removeEventListener('tuktuki-mode', h); }, [isDriver]);
  return { mode: isDriver ? mode : 'rider' as AppMode, setMode };
}
