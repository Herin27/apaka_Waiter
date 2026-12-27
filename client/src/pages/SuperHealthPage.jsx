import { useEffect, useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { superApi } from '../store/useSuperAuthStore';
import { Card, Input } from '../components/ui';

const date = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) : '-');
const wa = (h) => {
  let n = String(h.phone || '').replace(/\D/g, '');
  if (n.length === 10) n = `91${n}`;
  const when = h.daysLeft < 0 ? `ended on ${date(h.dueDate)}` : `ends on ${date(h.dueDate)}`;
  return n.length >= 11 ? `https://wa.me/${n}?text=${encodeURIComponent(`Hello, your Aapka Waiter ${h.status === 'TRIAL' ? 'trial' : 'plan'} for ${h.name} ${when}. Please renew to continue without a break.`)}` : null;
};

export default function SuperHealthPage() {
  const renewals = useLocation().pathname.endsWith('renewals');
  const [hotels, setHotels] = useState(null);
  const [search, setSearch] = useState('');
  useEffect(() => {
    superApi.get('/super/health').then((r) => setHotels(r.data.data.hotels)).catch((e) => toast.error(e.response?.data?.message || 'Could not load'));
  }, []);
  if (!hotels) return <p className="text-zinc-400">Loading…</p>;

  let shown = hotels.filter((h) => h.name.toLowerCase().includes(search.toLowerCase()));
  if (renewals) {
    shown = shown.filter((h) => h.status !== 'CANCELLED' && h.daysLeft !== null && h.daysLeft <= 7).sort((a, b) => a.daysLeft - b.daysLeft);
  }

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-extrabold text-white">{renewals ? 'Renewals: ending in 7 days or overdue' : 'Hotel health'}</h1>
      <Input placeholder="Search hotel" value={search} onChange={(e) => setSearch(e.target.value)} />
      {!shown.length && <p className="text-sm text-zinc-400">Nothing to show.</p>}
      {shown.map((h) => {
        const idle = !h.lastOrder || Date.now() - new Date(h.lastOrder) > 3 * 86400000;
        const link = wa(h);
        return (
          <Card key={h.id} className="p-4 text-sm text-zinc-200">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/dashboard/super/hotels/${h.id}/inspect`} className="mr-auto font-bold text-white">{h.name}</Link>
              <span>{h.status} · {h.plan}</span>
              {renewals && (link ? <a className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white" href={link} target="_blank" rel="noreferrer">WhatsApp reminder</a> : <span className="text-red-400">No phone number</span>)}
            </div>
            <p className={h.daysLeft !== null && h.daysLeft < 0 ? 'text-red-400' : ''}>
              Due: {date(h.dueDate)}{h.daysLeft !== null && ` (${h.daysLeft < 0 ? `${-h.daysLeft} days overdue` : `${h.daysLeft} days left`})`}
            </p>
            {!renewals && (
              <p>
                Orders today: <b>{h.ordersToday}</b> · Last order: <span className={idle ? 'text-amber-400' : ''}>{date(h.lastOrder)}</span> · Open tickets: <b>{h.openTickets}</b>
              </p>
            )}
          </Card>
        );
      })}
    </div>
  );
}
