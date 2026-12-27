import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import { Button } from '../ui';
import { FontAwesomeIcon as Icon } from '@fortawesome/react-fontawesome';
import { faCartShopping, faClipboardCheck, faTruck, faUtensils } from '@fortawesome/free-solid-svg-icons';
import RecipeEditor from './RecipeEditor';

const TABS = [
  ['Purchase', faCartShopping, 'Buy Stock', 'Choose supplier, enter what came, press Save. Stock goes up.'],
  ['Stock count', faClipboardCheck, 'Count Stock', 'Weigh what is really there, type it, press Save.'],
  ['Suppliers & dues', faTruck, 'Suppliers', 'Add your supplier first. Pay pending bills here.'],
  ['Recipe', faUtensils, 'Dish Recipe', 'Tell how much one plate uses. Stock then goes down by itself.'],
];

const box = 'rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-sm text-white';
const blank = { ingredientId: '', qty: '', unit: 'kg', amount: '' };

export default function StockManager({ ingredients, onChange }) {
  const [tab, setTab] = useState('Purchase');
  const [data, setData] = useState({ suppliers: [], purchases: [] });
  const [supplier, setSupplier] = useState({ name: '', phone: '', gstin: '' });
  const [bill, setBill] = useState({ supplierId: '', billNo: '', paid: '' });
  const [lines, setLines] = useState([blank]);
  const [counts, setCounts] = useState({});
  const [pay, setPay] = useState({});
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/stock').then((r) => setData(r.data.data)).catch(() => {});
  useEffect(() => { load(); }, []);

  const send = async (path, body, done) => {
    setBusy(true);
    try {
      await api.post(`/stock/${path}`, body);
      toast.success('Saved');
      done?.();
      load();
      onChange();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not save');
    } finally {
      setBusy(false);
    }
  };
  const setLine = (i, patch) => setLines(lines.map((l, n) => (n === i ? { ...l, ...patch } : l)));
  const input = (value, set, placeholder, type = 'text') => (
    <input className={box} type={type} placeholder={placeholder} value={value} onChange={(e) => set(e.target.value)} />
  );

  return (
    <div className="mt-6 space-y-3 rounded-xl border border-zinc-700 p-4">
      <h2 className="font-bold text-white">What do you want to do?</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {TABS.map(([key, icon, title]) => (
          <button key={key} type="button" onClick={() => setTab(key)} className={`rounded-2xl border p-4 text-center ${tab === key ? 'border-accent bg-accent/15' : 'border-zinc-700'}`}>
            <Icon icon={icon} className="h-7 w-7 text-accent" />
            <p className="mt-2 text-sm font-bold text-white">{title}</p>
          </button>
        ))}
      </div>
      <p className="rounded-lg bg-zinc-800 p-3 text-sm text-zinc-200">{TABS.find((t) => t[0] === tab)[3]}</p>
      {tab === 'Recipe' && <RecipeEditor ingredients={ingredients} />}

      {tab === 'Purchase' && (
        <>
          <div className="flex flex-wrap gap-2">
            <select className={box} value={bill.supplierId} onChange={(e) => setBill({ ...bill, supplierId: e.target.value })}>
              <option value="">Choose supplier</option>
              {data.suppliers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
            {input(bill.billNo, (v) => setBill({ ...bill, billNo: v }), 'Bill number')}
            {input(bill.paid, (v) => setBill({ ...bill, paid: v }), 'Paid now ₹', 'number')}
          </div>
          {lines.map((l, i) => (
            <div key={i} className="flex flex-wrap gap-2">
              <select className={box} value={l.ingredientId} onChange={(e) => setLine(i, { ingredientId: e.target.value, unit: ingredients.find((g) => g._id === e.target.value)?.unit || 'kg' })}>
                <option value="">Ingredient</option>
                {ingredients.map((g) => <option key={g._id} value={g._id}>{g.name} ({g.unit})</option>)}
              </select>
              {input(l.qty, (v) => setLine(i, { qty: v }), 'Quantity', 'number')}
              <select className={box} value={l.unit} onChange={(e) => setLine(i, { unit: e.target.value })}>
                {['kg', 'g', 'l', 'ml', 'pcs'].map((u) => <option key={u}>{u}</option>)}
              </select>
              {input(l.amount, (v) => setLine(i, { amount: v }), 'Line total ₹', 'number')}
              {lines.length > 1 && <Button size="sm" variant="danger" onClick={() => setLines(lines.filter((_, n) => n !== i))}>Remove</Button>}
            </div>
          ))}
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setLines([...lines, blank])}>Add row</Button>
            <Button size="sm" variant="primary" disabled={busy} onClick={() => send('purchases', { ...bill, lines }, () => { setLines([blank]); setBill({ supplierId: '', billNo: '', paid: '' }); })}>Save purchase</Button>
          </div>
        </>
      )}

      {tab === 'Suppliers & dues' && (
        <>
          <div className="flex flex-wrap gap-2">
            {input(supplier.name, (v) => setSupplier({ ...supplier, name: v }), 'Supplier name')}
            {input(supplier.phone, (v) => setSupplier({ ...supplier, phone: v }), 'Phone')}
            {input(supplier.gstin, (v) => setSupplier({ ...supplier, gstin: v }), 'GSTIN')}
            <Button size="sm" variant="primary" disabled={busy} onClick={() => send('suppliers', supplier, () => setSupplier({ name: '', phone: '', gstin: '' }))}>Add supplier</Button>
          </div>
          {data.purchases.filter((p) => p.total - p.paid > 0.001).map((p) => (
            <div key={p._id} className="flex flex-wrap items-center gap-2 text-sm text-zinc-200">
              <span>{data.suppliers.find((s) => s._id === p.supplierId)?.name} · Bill {p.billNo || '-'} · Due ₹{(p.total - p.paid).toFixed(2)}</span>
              {input(pay[p._id] || '', (v) => setPay({ ...pay, [p._id]: v }), 'Pay ₹', 'number')}
              <Button size="sm" disabled={busy} onClick={() => send(`purchases/${p._id}/pay`, { amount: pay[p._id] }, () => setPay({}))}>Pay</Button>
            </div>
          ))}
        </>
      )}

      {tab === 'Stock count' && (
        <>
          <p className="text-sm text-zinc-400">Count the real stock and type it here. Leave a box empty to skip it. Do this when the kitchen is closed.</p>
          {ingredients.map((g) => (
            <div key={g._id} className="flex flex-wrap items-center gap-2 text-sm text-zinc-200">
              <span className="w-56">{g.name}: system {g.currentStock} {g.unit}</span>
              {input(counts[g._id] ?? '', (v) => setCounts({ ...counts, [g._id]: v }), `Counted ${g.unit}`, 'number')}
            </div>
          ))}
          <Button size="sm" variant="primary" disabled={busy} onClick={() => send('count', { counts: Object.entries(counts).filter(([, v]) => v !== '').map(([ingredientId, counted]) => ({ ingredientId, counted })) }, () => setCounts({}))}>Save count</Button>
        </>
      )}
    </div>
  );
}
