import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, X } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';

export default function PastDueBanner() {
  const user = useAuthStore((s) => s.user);
  const [dismissed, setDismissed] = useState(false);

  const rest = user?.restaurant;
  const isPastDue = rest?.status === 'PAST_DUE';

  useEffect(() => {
    const todayKey = `past_due_dismissed_${new Date().toISOString().slice(0, 10)}`;
    if (localStorage.getItem(todayKey) === '1') {
      setDismissed(true);
    }
  }, []);

  if (!isPastDue || dismissed) return null;

  const daysLeft = rest?.currentPeriodEnd
    ? Math.max(0, Math.ceil((new Date(rest.currentPeriodEnd) - Date.now()) / 86400000))
    : 3;

  const handleDismiss = () => {
    const todayKey = `past_due_dismissed_${new Date().toISOString().slice(0, 10)}`;
    localStorage.setItem(todayKey, '1');
    setDismissed(true);
  };

  return (
    <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
        <span>
          Payment due in <strong>{daysLeft}</strong> day(s).{' '}
          <Link to="/dashboard/admin/billing" className="underline font-bold text-white">
            Pay now
          </Link>
        </span>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss billing warning for today"
        className="text-amber-300 hover:text-white cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
