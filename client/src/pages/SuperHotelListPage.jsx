import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FontAwesomeIcon as Icon } from '@fortawesome/react-fontawesome';
import { faComment as faWhatsapp, faPhone, faPlus, faScrewdriverWrench, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { superApi } from '../store/useSuperAuthStore';
import { Button, Card, Input } from '../components/ui';

const FILTERS = {
  All: () => true,
  Active: (h) => h.status === 'ACTIVE',
  Trial: (h) => h.status === 'TRIAL',
  'Paused / Suspended': (h) => ['PAUSED', 'SUSPENDED'].includes(h.status),
  'Due in 7 days': (h) => h.status !== 'CANCELLED' && h.daysLeft !== null && h.daysLeft <= 7,
  'Not using (3 days)': (h) => ['ACTIVE', 'TRIAL'].includes(h.status) && (!h.lastOrder || Date.now() - new Date(h.lastOrder) > 3 * 86400000),
};
const tone = { ACTIVE: 'text-emerald-400', TRIAL: 'text-sky-400', PAUSED: 'text-amber-400', SUSPENDED: 'text-red-400', CANCELLED: 'text-zinc-500' };
const SORTS = {
  name: (a, b) => a.name.localeCompare(b.name),
  due: (a, b) => (a.daysLeft ?? 9999) - (b.daysLeft ?? 9999),
  busy: (a, b) => b.ordersToday - a.ordersToday,
};
const digits = (p) => { const n = String(p || '').replace(/\D/g, ''); return n.length === 10 ? `91${n}` : n; };

export default function SuperHotelListPage() {
  const [hotels, setHotels] = useState(null);
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(1);

  useEffect(() => {
    superApi.get('/super/health').then((r) => setHotels(r.data.data.hotels)).catch((e) => { setHotels([]); toast.error(e.response?.data?.message || 'Could not load hotels'); });
  }, []);
  if (!hotels) return <p className="text-zinc-400">Loading…</p>;

  const q = search.toLowerCase();
  const shown = hotels.filter(FILTERS[filter]).filter((h) => `${h.name} ${h.city} ${h.owner} ${h.phone} ${h.email}`.toLowerCase().includes(q)).sort(SORTS[sort]);
  const pages = Math.max(1, Math.ceil(shown.length / 12));
  const current = Math.min(page, pages);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-black text-white">Hotels</h1>
        <Link to="/dashboard/super/hotels/tools"><Button size="sm"><Icon icon={faScrewdriverWrench} /> Bulk tools</Button></Link>
        <Link to="/dashboard/super/hotels/new"><Button size="sm" variant="primary"><Icon icon={faPlus} /> Add hotel</Button></Link>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
        {Object.entries(FILTERS).map(([label, match]) => (
          <button key={label} type="button" onClick={() => { setFilter(label); setPage(1); }} className={`rounded-xl border p-3 text-left ${filter === label ? 'border-accent bg-accent/15' : 'border-zinc-700'}`}>
            <p className="text-2xl font-black text-white">{hotels.filter(match).length}</p>
            <p className="text-xs text-zinc-400">{label}</p>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="flex-1"><Input placeholder="Search name, city, owner or phone" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
        <select className="rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-sm text-white" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="name">Sort: Name</option>
          <option value="due">Sort: Due soonest</option>
          <option value="busy">Sort: Most orders today</option>
        </select>
      </div>
      {!shown.length && <p className="text-sm text-zinc-400">No hotels match.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {shown.slice((current - 1) * 12, current * 12).map((h) => (
          <Card key={h.id} className="p-4 space-y-2 text-sm text-zinc-300">
            <div className="flex items-start gap-2">
              <div className="mr-auto">
                <p className="font-bold text-white">{h.name}</p>
                <p className="text-xs">{[h.city, h.owner].filter(Boolean).join(' · ')}</p>
              </div>
              <span className={`text-xs font-bold ${tone[h.status] || ''}`}>{h.status} · {h.plan}</span>
            </div>
            <p>Today: <b className="text-white">{h.ordersToday}</b> orders · Tickets: <b className="text-white">{h.openTickets}</b></p>
            {h.daysLeft !== null && h.daysLeft <= 7 && (
              <p className="text-amber-400"><Icon icon={faTriangleExclamation} /> {h.daysLeft < 0 ? `${-h.daysLeft} days overdue` : `Due in ${h.daysLeft} days`}</p>
            )}
            <div className="flex items-center gap-3">
              {h.phone && <a className="text-accent" href={`tel:${h.phone}`}><Icon icon={faPhone} /> Call</a>}
              {h.phone && <a className="text-emerald-400" href={`https://wa.me/${digits(h.phone)}`} target="_blank" rel="noreferrer"><Icon icon={faWhatsapp} /> WhatsApp</a>}
              <Link className="ml-auto" to={`/dashboard/super/hotels/${h.id}/inspect`}><Button size="sm" variant="primary">Open</Button></Link>
            </div>
          </Card>
        ))}
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-xs text-zinc-300">
          <Button size="sm" disabled={current <= 1} onClick={() => setPage(current - 1)}>Previous</Button>
          Page {current} of {pages}
          <Button size="sm" disabled={current >= pages} onClick={() => setPage(current + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
