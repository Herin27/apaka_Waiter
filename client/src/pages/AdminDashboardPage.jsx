import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon as Icon } from '@fortawesome/react-fontawesome';
import { faBagShopping, faBell, faChartColumn, faCircle, faCircleCheck, faFireBurner, faReceipt, faRotateRight } from '@fortawesome/free-solid-svg-icons';
import api from '../api/axios';
import { useSocket } from '../api/socket';
import { useAuthStore } from '../store/useAuthStore';
import { Card, Button, Skeleton } from '../components/ui';
import { formatCurrency } from '../utils/formatters';
import FloorMap from '../components/floor/FloorMap';

const BIG = [
  ['/dashboard/parcel', faBagShopping, 'New Parcel'],
  ['/dashboard/bills', faReceipt, 'Bills'],
  ['/dashboard/kitchen', faFireBurner, 'Kitchen'],
  ['/dashboard/admin/reports', faChartColumn, 'Reports'],
];

export default function AdminDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [home, tables] = await Promise.all([api.get('/desk/home'), api.get('/tables')]);
      setData({ ...home.data.data, tables: tables.data.data.tables || [] });
      setError('');
    } catch (e) {
      setError(e.response?.data?.message || 'Could not load. Check your internet.');
    }
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]);
  useSocket('order:new', load);
  useSocket('bill:paid', load);
  useSocket('payment:requested', load);
  useSocket('table:updated', load);

  const retry = error && (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
      <span>{error}{data && ' The numbers below may be old.'}</span>
      <Button size="sm" onClick={load}><Icon icon={faRotateRight} /> Retry</Button>
    </div>
  );
  if (!data) return <div className="space-y-4">{retry || <Skeleton className="h-64 w-full" />}</div>;

  const tables = data.tables.filter((t) => t.section !== 'Parcel');
  const busy = tables.filter((t) => t.status !== 'EMPTY').length;
  const alerts = [
    [data.billsWaiting, 'tables want the bill', '/dashboard/bills'],
    [data.calls, 'waiter calls not finished', '/dashboard/waiter'],
    [data.late, 'orders late by more than 15 minutes', '/dashboard/kitchen'],
    [data.lowStock, 'items low in stock', '/dashboard/admin/inventory'],
  ].filter(([n]) => n > 0);
  const setup = [
    ['Add menu', data.setup.menu, '/dashboard/admin/menu'],
    ['Add tables', data.setup.tables, '/dashboard/admin/tables'],
    ['Print QR codes', data.setup.order, '/dashboard/admin/tables'],
    ['Add staff', data.setup.staff, '/dashboard/admin/staff'],
    ['Take a test order', data.setup.order, '/dashboard/parcel'],
  ];

  return (
    <div className="space-y-5 pb-16">
      <div>
        <h1 className="text-xl font-black text-white">Home</h1>
        <p className="text-sm text-zinc-400">{user?.branch?.name || user?.restaurant?.name}</p>
      </div>
      {retry}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {BIG.map(([to, icon, label]) => (
          <Link key={to} to={to} className="rounded-2xl border border-accent/40 bg-accent/10 p-4 text-center hover:bg-accent/20">
            <Icon icon={icon} className="h-7 w-7 text-accent" />
            <p className="mt-2 font-bold text-white">{label}</p>
          </Link>
        ))}
      </div>

      {setup.some(([, done]) => !done) && (
        <Card className="p-4 space-y-2">
          <h2 className="font-bold text-white">Start your hotel</h2>
          {setup.map(([label, done, to]) => (
            <Link key={label} to={to} className={`flex items-center gap-2 text-sm ${done ? 'text-zinc-500' : 'text-white'}`}>
              <Icon icon={done ? faCircleCheck : faCircle} className={done ? 'text-emerald-400' : 'text-zinc-600'} />
              <span>{label}</span>
            </Link>
          ))}
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Money Collected', formatCurrency(data.collected)], ['Orders', data.orders], ['Busy Tables', `${busy} / ${tables.length}`], ['Waiting for Payment', formatCurrency(data.waiting)]].map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-xs text-zinc-400">{label}</p>
            <p className="mt-1 text-2xl font-black text-white">{value}</p>
          </Card>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 text-sm text-zinc-300">
        {[['Cash', data.methods.CASH], ['UPI', data.methods.UPI], ['Card', data.methods.CARD], ['Online / other', data.methods.OTHER], ['Tips included', data.tips]].map(([label, value]) => (
          <span key={label} className="rounded-full border border-zinc-700 px-3 py-1"><span>{label}</span>: <b className="text-white">{formatCurrency(value)}</b></span>
        ))}
      </div>

      <Card className="p-4 space-y-2">
        <h2 className="font-bold text-white"><Icon icon={faBell} className="text-amber-400" /> Needs attention</h2>
        {!alerts.length && <p className="text-sm text-emerald-400">All good right now.</p>}
        {alerts.map(([n, label, to]) => (
          <Link key={label} to={to} className="block rounded-lg bg-amber-500/10 p-2 text-sm text-amber-300"><b>{n}</b> <span>{label}</span></Link>
        ))}
      </Card>

      <Card className="p-4 space-y-2">
        <h2 className="font-bold text-white">Today’s top 5 dishes</h2>
        {!data.top.length && <p className="text-sm text-zinc-400">No orders yet today.</p>}
        {data.top.map((d) => (
          <div key={d.name} className="flex justify-between text-sm text-zinc-200"><span>{d.name}</span><b>{d.qty}</b></div>
        ))}
      </Card>

      <FloorMap tables={tables} enableSocket />
    </div>
  );
}
