import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { Button } from '../components/ui';

const box = 'rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-sm text-white';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const ADD = ['Orders', 'Qty', 'Subtotal', 'Tax', 'Total', 'Amount', 'Tip', 'Tips', 'Payments', 'Taxable value', 'CGST', 'SGST', 'Total tax', 'Value', 'Coupon discount', 'Loyalty discount', 'Paid', 'Due', 'Value ₹'];
const ago = (n) => new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const PRESETS = [
  ['Today', () => [today(), today()]],
  ['Yesterday', () => [ago(1), ago(1)]],
  ['Last 7 days', () => [ago(6), today()]],
  ['This month', () => [`${today().slice(0, 8)}01`, today()]],
];
const MONEY = ['Subtotal', 'Tax', 'Total', 'Amount', 'Tip', 'Tips', 'Taxable value', 'CGST', 'SGST', 'Total tax', 'Value', 'Paid', 'Due', 'Price', 'Margin', 'Food cost', 'Spent'];
const show = (c, v) => (MONEY.includes(c) && typeof v === 'number' ? `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : v);
const cell = (v) => {
  let s = String(v ?? '');
  // Stop Excel from running text such as =HYPERLINK() as a formula
  if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export default function AdminReportsPage() {
  const [list, setList] = useState([]);
  const [id, setId] = useState('day-summary');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sort, setSort] = useState({ col: '', dir: 1 });

  useEffect(() => {
    api.get('/reports/list').then((r) => setList(r.data.data.reports)).catch(() => toast.error('Could not load reports'));
  }, []);
  useEffect(() => {
    let live = true;
    setRows([]);
    setSort({ col: '', dir: 1 });
    setLoading(true);
    api.get(`/reports/run/${id}?from=${from}&to=${to}`)
      .then((r) => live && setRows(r.data.data.rows))
      .catch((e) => live && toast.error(e.response?.data?.message || 'Report failed'))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [id, from, to]);

  const name = list.find((r) => r.id === id)?.name || 'Report';
  const shown = rows.filter((r) => Object.values(r).join(' ').toLowerCase().includes(search.toLowerCase()));
  if (sort.col) {
    shown.sort((a, b) => sort.dir * String(a[sort.col] ?? '').localeCompare(String(b[sort.col] ?? ''), undefined, { numeric: true }));
  }
  const total = (c) => Math.round(shown.reduce((s, r) => s + (Number(r[c]) || 0), 0) * 100) / 100;
  const cols = Object.keys(rows[0] || {});

  const download = () => {
    const csv = [cols, ...shown.map((r) => cols.map((c) => r[c]))].map((line) => line.map(cell).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${id}_${from}_${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <style>{'@media print { body * { visibility: hidden; } #report, #report * { visibility: visible; color: #000 !important; } #report { position: absolute; left: 0; top: 0; width: 100%; overflow: visible; } }'}</style>
      <h1 className="text-xl font-black text-white">Reports</h1>
      {[...new Set(list.map((r) => r.group))].map((g) => (
        <div key={g} className="flex flex-wrap items-center gap-2">
          <span className="w-20 text-xs font-bold uppercase text-zinc-500">{g}</span>
          {list.filter((r) => r.group === g).map((r) => (
            <button key={r.id} type="button" onClick={() => setId(r.id)} className={`rounded-full border px-3 py-1 text-xs ${r.id === id ? 'border-accent bg-accent/15 text-accent font-bold' : 'border-zinc-700 text-zinc-300'}`}>
              {r.name}
            </button>
          ))}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map(([label, dates]) => (
          <Button key={label} size="sm" variant={dates().join() === `${from},${to}` ? 'primary' : undefined} onClick={() => { const [f, t] = dates(); setFrom(f); setTo(t); }}>{label}</Button>
        ))}
        <input type="date" className={box} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" className={box} value={to} onChange={(e) => setTo(e.target.value)} />
        <input className={box} placeholder="Search staff, item, table..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button size="sm" onClick={download} disabled={!shown.length}>Excel (CSV)</Button>
        <Button size="sm" onClick={() => window.print()} disabled={!shown.length}>Print / PDF</Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Rows', shown.length], ...cols.filter((c) => ADD.includes(c)).slice(-3).map((c) => [c, show(c, total(c))])].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-zinc-700 p-3">
            <p className="text-xs text-zinc-400">{label}</p>
            <p className="text-xl font-black text-white">{value}</p>
          </div>
        ))}
      </div>
      <div id="report" className="overflow-x-auto rounded-xl border border-zinc-700 p-3">
        <p className="mb-2 font-bold text-white">{name}: {from} to {to}</p>
        {!shown.length ? (
          <p className="text-sm text-zinc-400">{loading ? 'Loading...' : 'No data for this selection.'}</p>
        ) : (
          <table className="w-full text-left text-sm text-zinc-200">
            <thead>
              <tr>{cols.map((c) => <th key={c} onClick={() => setSort({ col: c, dir: sort.col === c ? -sort.dir : 1 })} className="cursor-pointer whitespace-nowrap border-b border-zinc-700 p-2">{c}{sort.col === c ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</th>)}</tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={i} className="odd:bg-zinc-900/40">{cols.map((c) => <td key={c} className="border-b border-zinc-800 p-2">{show(c, r[c])}</td>)}</tr>
              ))}
              <tr className="font-bold">
                {cols.map((c, i) => (
                  <td key={c} className="p-2">
                    {ADD.includes(c) ? show(c, total(c)) : i === 0 ? 'Total' : ''}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
