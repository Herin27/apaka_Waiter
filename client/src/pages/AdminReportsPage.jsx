import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FontAwesomeIcon as Icon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faBan, faBoxesStacked, faCashRegister, faClipboardList, faClock, faFileExcel, faFileInvoiceDollar, faFireBurner, faIndianRupeeSign, faPercent, faPrint, faRotateLeft, faScaleBalanced, faStar, faTable, faTruck, faUsers, faUtensils, faWallet } from '@fortawesome/free-solid-svg-icons';
import api from '../api/axios';
import { Button } from '../components/ui';

// id: [icon, simple name, what it tells the owner]
const EASY = {
  'day-summary': [faIndianRupeeSign, 'Daily Sales', 'How much did I sell each day?'],
  items: [faUtensils, 'Top Dishes', 'Which dishes sell the most?'],
  'payment-modes': [faWallet, 'Cash / UPI / Card', 'How did customers pay?'],
  tips: [faIndianRupeeSign, 'Waiter Tips', 'How much tip to give each waiter'],
  stock: [faBoxesStacked, 'Stock Left', 'What is in my kitchen now?'],
  orders: [faClipboardList, 'All Orders', 'Every order one by one'],
  categories: [faClipboardList, 'By Category', 'Starters, drinks, main course'],
  variants: [faUtensils, 'Sizes & Extras', 'Which sizes and add-ons sell?'],
  hours: [faClock, 'Busy Hours', 'When is the rush?'],
  tables: [faTable, 'Table Sales', 'Which tables earn more?'],
  payments: [faCashRegister, 'Every Payment', 'Each payment with time'],
  cashiers: [faUsers, 'Cashier Collection', 'Who collected how much?'],
  gst: [faFileInvoiceDollar, 'GST', 'Tax on orders'],
  discounts: [faPercent, 'Discounts', 'How much discount was given?'],
  refunds: [faRotateLeft, 'Refunds', 'Money given back'],
  drawer: [faCashRegister, 'Cash Box', 'Is the cash short or extra?'],
  cancelled: [faBan, 'Cancelled Orders', 'What was cancelled, and why?'],
  voided: [faBan, 'Removed Dishes', 'Dishes removed from orders'],
  actions: [faUsers, 'Staff Activity', 'Who did what?'],
  waiters: [faUsers, 'Waiter Orders', 'Who confirmed how many?'],
  kitchen: [faFireBurner, 'Cooking Time', 'How long does food take?'],
  movements: [faBoxesStacked, 'Stock History', 'Stock added and used'],
  'food-cost': [faScaleBalanced, 'Dish Profit', 'How much do I earn per plate?'],
  purchases: [faTruck, 'Buying & Dues', 'What did I buy and owe?'],
  variance: [faScaleBalanced, 'Missing Stock', 'Count compared with system'],
  customers: [faUsers, 'Best Customers', 'Who spends the most?'],
  feedback: [faStar, 'Ratings', 'What do customers say?'],
};
const MAIN = ['day-summary', 'items', 'payment-modes', 'stock'];
const box = 'rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-sm text-white';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const ADD = ['Discount', 'Orders', 'Qty', 'Subtotal', 'Tax', 'Total', 'Amount', 'Tip', 'Tips', 'Payments', 'Taxable value', 'CGST', 'SGST', 'Total tax', 'Value', 'Coupon discount', 'Loyalty discount', 'Paid', 'Due', 'Value ₹', 'Own table tip ₹', 'Equal share ₹'];
const ago = (n) => new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const PRESETS = [
  ['Today', () => [today(), today()]],
  ['Yesterday', () => [ago(1), ago(1)]],
  ['Last 7 days', () => [ago(6), today()]],
  ['This month', () => [`${today().slice(0, 8)}01`, today()]],
];
const MONEY = ['Discount', 'Subtotal', 'Tax', 'Total', 'Amount', 'Tip', 'Tips', 'Taxable value', 'CGST', 'SGST', 'Total tax', 'Value', 'Paid', 'Due', 'Price', 'Margin', 'Food cost', 'Spent'];
const show = (c, v) => (MONEY.includes(c) && typeof v === 'number' ? `₹${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : v);
const cell = (v) => {
  let s = String(v ?? '');
  // Stop Excel from running text such as =HYPERLINK() as a formula
  if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export default function AdminReportsPage() {
  const [list, setList] = useState([]);
  const [id, setId] = useState('');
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
    if (!id) return undefined;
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

  const name = EASY[id]?.[1] || 'Report';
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

  const card = (rid) => {
    const [icon, title, help] = EASY[rid];
    return (
      <button key={rid} type="button" onClick={() => { setSearch(''); setId(rid); }} className="rounded-2xl border border-zinc-700 p-4 text-left hover:border-accent">
        <Icon icon={icon} className="h-7 w-7 text-accent" />
        <p className="mt-2 font-bold text-white">{title}</p>
        <p className="text-xs text-zinc-400">{help}</p>
      </button>
    );
  };
  const grid = 'grid grid-cols-2 gap-3 md:grid-cols-4';

  if (!id) {
    const groups = [...new Set(list.map((r) => r.group))];
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-black text-white">Reports: tap what you want to know</h1>
        <div className={grid}>{MAIN.map(card)}</div>
        {groups.map((g) => (
          <details key={g} className="rounded-2xl border border-zinc-800 p-3">
            <summary className="cursor-pointer font-bold text-zinc-200">More {g} reports</summary>
            <div className={`${grid} mt-3`}>{list.filter((r) => r.group === g && !MAIN.includes(r.id) && EASY[r.id]).map((r) => card(r.id))}</div>
          </details>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <style>{'@media print { body * { visibility: hidden; } #report, #report * { visibility: visible; color: #000 !important; } #report { position: absolute; left: 0; top: 0; width: 100%; overflow: visible; } }'}</style>
      <div className="flex items-center gap-3">
        <Button size="sm" onClick={() => setId('')}><Icon icon={faArrowLeft} /> Back</Button>
        <Icon icon={EASY[id][0]} className="h-6 w-6 text-accent" />
        <div>
          <h1 className="text-xl font-black text-white">{name}</h1>
          <p className="text-xs text-zinc-400">{EASY[id][2]}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {PRESETS.map(([label, dates]) => (
          <Button key={label} size="sm" variant={dates().join() === `${from},${to}` ? 'primary' : undefined} onClick={() => { const [f, t] = dates(); setFrom(f); setTo(t); }}>{label}</Button>
        ))}
        <input type="date" className={box} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" className={box} value={to} onChange={(e) => setTo(e.target.value)} />
        <input className={box} placeholder="Search staff, item, table..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button size="sm" onClick={download} disabled={!shown.length}><Icon icon={faFileExcel} /> Excel</Button>
        <Button size="sm" onClick={() => window.print()} disabled={!shown.length}><Icon icon={faPrint} /> Print</Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[['Entries', shown.length], ...cols.filter((c) => ADD.includes(c)).slice(-3).map((c) => [c, show(c, total(c))])].map(([label, value]) => (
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
