import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { Button } from '../components/ui';

const box = 'rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-sm text-white';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const ADD = ['Orders', 'Qty', 'Subtotal', 'Tax', 'Total', 'Amount', 'Tip', 'Tips', 'Payments', 'Taxable value', 'CGST', 'SGST', 'Total tax', 'Value', 'Coupon discount', 'Loyalty discount'];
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

  useEffect(() => {
    api.get('/reports/list').then((r) => setList(r.data.data.reports)).catch(() => toast.error('Could not load reports'));
  }, []);
  useEffect(() => {
    let live = true;
    setRows([]);
    setLoading(true);
    api.get(`/reports/run/${id}?from=${from}&to=${to}`)
      .then((r) => live && setRows(r.data.data.rows))
      .catch((e) => live && toast.error(e.response?.data?.message || 'Report failed'))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [id, from, to]);

  const name = list.find((r) => r.id === id)?.name || 'Report';
  const shown = rows.filter((r) => Object.values(r).join(' ').toLowerCase().includes(search.toLowerCase()));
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
      <div className="flex flex-wrap gap-2">
        <select className={box} value={id} onChange={(e) => setId(e.target.value)}>
          {[...new Set(list.map((r) => r.group))].map((g) => (
            <optgroup key={g} label={g}>
              {list.filter((r) => r.group === g).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </optgroup>
          ))}
        </select>
        <input type="date" className={box} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" className={box} value={to} onChange={(e) => setTo(e.target.value)} />
        <input className={box} placeholder="Search staff, item, table..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button size="sm" onClick={download} disabled={!shown.length}>Excel (CSV)</Button>
        <Button size="sm" onClick={() => window.print()} disabled={!shown.length}>Print / PDF</Button>
      </div>
      <div id="report" className="overflow-x-auto rounded-xl border border-zinc-700 p-3">
        <p className="mb-2 font-bold text-white">{name}: {from} to {to}</p>
        {!shown.length ? (
          <p className="text-sm text-zinc-400">{loading ? 'Loading...' : 'No data for this selection.'}</p>
        ) : (
          <table className="w-full text-left text-sm text-zinc-200">
            <thead>
              <tr>{cols.map((c) => <th key={c} className="border-b border-zinc-700 p-2">{c}</th>)}</tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={i}>{cols.map((c) => <td key={c} className="border-b border-zinc-800 p-2">{r[c]}</td>)}</tr>
              ))}
              <tr className="font-bold">
                {cols.map((c, i) => (
                  <td key={c} className="p-2">
                    {ADD.includes(c) ? Math.round(shown.reduce((s, r) => s + (Number(r[c]) || 0), 0) * 100) / 100 : i === 0 ? 'Total' : ''}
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
