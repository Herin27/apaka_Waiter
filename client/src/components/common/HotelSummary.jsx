import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FontAwesomeIcon as Icon } from '@fortawesome/react-fontawesome';
import { faCalendarPlus, faCircleCheck, faCircleXmark, faEnvelope, faKey, faPause, faPlay, faBan } from '@fortawesome/free-solid-svg-icons';
import { superApi } from '../../store/useSuperAuthStore';
import { Button, Card, Input } from '../ui';

// key: [label, icon, needs days]
const ACTIONS = {
  'extend-due-date': ['Give more days', faCalendarPlus, true],
  'extend-trial': ['Extend trial', faCalendarPlus, true],
  reactivate: ['Turn on again', faPlay],
  pause: ['Pause', faPause],
  suspend: ['Suspend', faBan],
  'reset-admin-password': ['Password link', faKey],
  'resend-welcome': ['Welcome email', faEnvelope],
};
const date = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) : '-');

export default function HotelSummary({ id, detail, reload }) {
  const [action, setAction] = useState('');
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setReason(''); }, [action]);
  const r = detail?.restaurant;
  if (!r) return null;

  const usage = detail.usage || {};
  const due = r.status === 'TRIAL' ? r.trialEndsAt : r.currentPeriodEnd || r.trialEndsAt;
  const left = due ? Math.ceil((new Date(due) - Date.now()) / 86400000) : null;
  const stopped = ['PAUSED', 'SUSPENDED', 'CANCELLED'].includes(r.status);
  const available = Object.keys(ACTIONS).filter((k) => {
    if (k === 'extend-trial') return r.status === 'TRIAL';
    if (k === 'reactivate') return stopped;
    if (k === 'pause' || k === 'suspend') return !stopped;
    return true;
  });
  const setup = [
    ['Menu added', (usage.menuItems ?? usage.dishes ?? detail.menuItems?.length ?? 0) > 0],
    ['Tables added', (usage.tables ?? detail.tables?.length ?? 0) > 0],
    ['Staff added', (usage.staff ?? detail.users?.length ?? 0) > 1],
    ['GSTIN filled', Boolean(r.gstin)],
    ['Owner phone filled', Boolean(r.ownerContact?.phone)],
  ];

  const run = async () => {
    setBusy(true);
    try {
      await superApi.post(`/super/restaurants/${id}/${action}`, { reason, note: reason, days: Number(days) });
      toast.success('Done');
      setAction('');
      reload();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not do this');
    }
    setBusy(false);
  };

  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <Card className="p-4 space-y-1 text-sm text-zinc-300">
        <p className="text-xs text-zinc-500">Account</p>
        <p className="text-lg font-black text-white">{r.status} · {r.planCode}</p>
        <p className={left !== null && left < 0 ? 'text-red-400' : ''}>Due: {date(due)}{left !== null && ` (${left < 0 ? `${-left} days overdue` : `${left} days left`})`}</p>
        <p>Joined: {date(r.createdAt)}</p>
        <p>{r.ownerContact?.name} {r.ownerContact?.phone && <a className="text-accent" href={`tel:${r.ownerContact.phone}`}>{r.ownerContact.phone}</a>}</p>
        <p className="break-all">{r.ownerContact?.email}</p>
      </Card>
      <Card className="p-4 space-y-1 text-sm">
        <p className="text-xs text-zinc-500">Setup checklist: {setup.filter(([, ok]) => ok).length} of {setup.length}</p>
        {setup.map(([label, ok]) => (
          <p key={label} className={ok ? 'text-zinc-300' : 'text-amber-400'}><Icon icon={ok ? faCircleCheck : faCircleXmark} /> {label}</p>
        ))}
      </Card>
      <Card className="p-4 space-y-2 text-sm">
        <p className="text-xs text-zinc-500">Quick actions</p>
        <div className="flex flex-wrap gap-2">
          {available.map((k) => (
            <Button key={k} size="sm" variant={action === k ? 'primary' : undefined} onClick={() => setAction(action === k ? '' : k)}>
              <Icon icon={ACTIONS[k][1]} /> {ACTIONS[k][0]}
            </Button>
          ))}
        </div>
        {action && (
          <div className="space-y-2">
            {ACTIONS[action][2] && <Input label="Number of days" type="number" min="1" value={days} onChange={(e) => setDays(e.target.value)} />}
            <Input label="Reason (saved in audit log)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Button size="sm" variant="primary" disabled={busy || reason.trim().length < 5} onClick={run}>Confirm: {ACTIONS[action][0]}</Button>
          </div>
        )}
      </Card>
    </div>
  );
}
