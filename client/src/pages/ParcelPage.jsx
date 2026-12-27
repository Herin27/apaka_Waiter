import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FontAwesomeIcon as Icon } from '@fortawesome/react-fontawesome';
import { faBagShopping, faMinus, faPlus } from '@fortawesome/free-solid-svg-icons';
import api from '../api/axios';
import { Button } from '../components/ui';

const box = 'w-full rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-white';

export default function ParcelPage() {
  const [menu, setMenu] = useState([]);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const [table, setTable] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/menu-items?limit=500').then((r) => setMenu(r.data.data.items || [])).catch(() => toast.error('Could not load menu'));
  }, []);

  const change = (id, dish, variant, step) => {
    setCart((old) => {
      const found = old.find((c) => c.id === id);
      if (!found) return [...old, { id, menuItemId: dish._id, name: variant ? `${dish.name.en} (${variant.name})` : dish.name.en, variantName: variant?.name, price: variant?.price ?? dish.price, qty: 1 }];
      return old.map((c) => (c.id === id ? { ...c, qty: c.qty + step } : c)).filter((c) => c.qty > 0);
    });
    setKey(crypto.randomUUID());
  };

  const place = async () => {
    setBusy(true);
    try {
      // Keep the same parcel number if the first try failed
      const parcel = table || (await api.post('/desk/parcel')).data.data.table;
      setTable(parcel);
      await api.post('/orders', {
        tableId: parcel._id,
        idempotencyKey: key,
        items: cart.map(({ menuItemId, qty, variantName }) => ({ menuItemId, qty, ...(variantName ? { variantName } : {}) })),
      });
      toast.success(`${parcel.name} sent to kitchen`);
      navigate('/dashboard/bills');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not place the order');
    } finally {
      setBusy(false);
    }
  };

  const dishes = menu.filter((d) => d.isAvailable !== false && `${Object.values(d.name).join(' ')}`.toLowerCase().includes(search.toLowerCase()));
  const total = cart.reduce((s, c) => s + c.price * c.qty, 0);

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-black text-white"><Icon icon={faBagShopping} className="text-accent" /> Parcel Order</h1>
      <input className={box} placeholder="Search dish" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto md:grid-cols-4">
        {dishes.flatMap((d) => (d.variants?.length ? d.variants : [null]).map((v) => (
          <button key={`${d._id}-${v?.name || ''}`} type="button" onClick={() => change(`${d._id}-${v?.name || ''}`, d, v, 1)} className="rounded-xl border border-zinc-700 p-3 text-left text-sm text-white hover:border-accent">
            <b>{d.name.en}</b>{v ? ` (${v.name})` : ''}<br />₹{v?.price ?? d.price}
          </button>
        )))}
      </div>
      {cart.map((c) => (
        <div key={c.id} className="flex items-center gap-2 text-white">
          <span className="mr-auto">{c.name}</span>
          <Button size="sm" onClick={() => change(c.id, null, null, -1)}><Icon icon={faMinus} /></Button>
          <b>{c.qty}</b>
          <Button size="sm" onClick={() => change(c.id, null, null, 1)}><Icon icon={faPlus} /></Button>
          <span className="w-20 text-right">₹{c.price * c.qty}</span>
        </div>
      ))}
      <Button variant="primary" className="w-full" disabled={!cart.length || busy} onClick={place}>Send to Kitchen and Bill: ₹{total} + tax</Button>
    </div>
  );
}
