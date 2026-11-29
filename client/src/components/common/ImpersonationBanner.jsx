import { useEffect, useState } from 'react';
import { Eye, LogOut } from 'lucide-react';

export default function ImpersonationBanner() {
  const [impState, setImpState] = useState(() => {
    try {
      const raw = localStorage.getItem('aw_impersonation_meta');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [secondsLeft, setSecondsLeft] = useState(() => {
    if (!impState?.expiresAt) return 0;
    return Math.max(0, Math.floor((new Date(impState.expiresAt).getTime() - Date.now()) / 1000));
  });

  useEffect(() => {
    const sync = () => {
      try {
        const raw = localStorage.getItem('aw_impersonation_meta');
        const parsed = raw ? JSON.parse(raw) : null;
        setImpState(parsed);
        if (parsed?.expiresAt) {
          setSecondsLeft(Math.max(0, Math.floor((new Date(parsed.expiresAt).getTime() - Date.now()) / 1000)));
        }
      } catch {}
    };
    window.addEventListener('storage', sync);
    window.addEventListener('impersonation:changed', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('impersonation:changed', sync);
    };
  }, []);

  useEffect(() => {
    if (!impState) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          localStorage.removeItem('aw_impersonation_token');
          localStorage.removeItem('aw_impersonation_meta');
          setImpState(null);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [impState]);

  if (!impState || !localStorage.getItem('aw_impersonation_token')) return null;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const exitSupportView = () => {
    localStorage.removeItem('aw_impersonation_token');
    localStorage.removeItem('aw_impersonation_meta');
    setImpState(null);
    window.dispatchEvent(new Event('impersonation:changed'));
    window.location.href = '/dashboard/super/hotels';
  };

  return (
    <div className="bg-red-600 text-white px-4 py-2 text-xs font-extrabold flex items-center justify-between gap-3 sticky top-0 z-50">
      <div className="flex items-center gap-2">
        <Eye className="h-4 w-4 shrink-0" />
        <span>
          Support view: read-only, expires in {mins}:{secs}
          {impState.hotelName ? ` (${impState.hotelName})` : ''}
        </span>
      </div>
      <button
        type="button"
        onClick={exitSupportView}
        className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
      >
        <LogOut className="h-3.5 w-3.5" />
        Exit support view
      </button>
    </div>
  );
}
