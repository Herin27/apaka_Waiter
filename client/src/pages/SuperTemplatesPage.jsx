import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { superApi, useSuperAuthStore } from '../store/useSuperAuthStore';
import { Button, Card } from '../components/ui';

const box = 'min-w-0 rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-sm text-white';
const fail = (e) => toast.error(e.response?.data?.message || 'Something went wrong');
const newDish = { nameEn: '', nameGu: '', nameHi: '', price: 0, isVeg: true };

export default function SuperTemplatesPage() {
  const canEdit = useSuperAuthStore((s) => (s.superUser?.superRole || 'OWNER') === 'OWNER');
  const [list, setList] = useState([]);
  const [tpl, setTpl] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { superApi.get('/super/menu-templates').then((r) => setList(r.data.data.templates)).catch(fail); }, []);

  const setCats = (categories) => setTpl({ ...tpl, categories });
  const setCat = (c, patch) => setCats(tpl.categories.map((x, i) => (i === c ? { ...x, ...patch } : x)));
  const setDish = (c, d, patch) => setCat(c, { items: tpl.categories[c].items.map((x, i) => (i === d ? { ...x, ...patch } : x)) });

  const save = () => {
    const bad = tpl.categories.some((c) => !c.nameEn.trim() || c.items.some((i) => !i.nameEn.trim() || i.price === '' || Number(i.price) < 0));
    if (bad) return toast.error('Every category and dish needs an English name and a price');
    setBusy(true);
    return superApi.patch(`/super/menu-templates/${tpl._id}`, { name: tpl.name, description: tpl.description, categories: tpl.categories })
      .then((r) => { toast.success('Template saved'); setList(list.map((t) => (t._id === tpl._id ? r.data.data.template : t))); })
      .catch(fail)
      .finally(() => setBusy(false));
  };
  const text = (value, onChange, placeholder, type = 'text') => (
    <input className={box} type={type} placeholder={placeholder} value={value ?? ''} disabled={!canEdit} onChange={(e) => onChange(e.target.value)} />
  );

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-extrabold text-white">Menu templates</h1>
      <p className="text-sm text-zinc-400">Ready menus for new hotels. Changes here don’t change hotels that already imported one.</p>
      <div className="flex flex-wrap gap-2">
        {list.map((t) => <Button key={t._id} size="sm" variant={tpl?._id === t._id ? 'primary' : undefined} onClick={() => setTpl(structuredClone(t))}>{t.name}</Button>)}
      </div>
      {tpl?.categories.map((cat, c) => (
        <Card key={c} className="p-4 space-y-2">
          <div className="flex flex-wrap gap-2">
            {text(cat.nameEn, (v) => setCat(c, { nameEn: v }), 'Category (English)')}
            {text(cat.nameGu, (v) => setCat(c, { nameGu: v }), 'ગુજરાતી')}
            {text(cat.nameHi, (v) => setCat(c, { nameHi: v }), 'हिन्दी')}
            <select className={box} value={cat.station} disabled={!canEdit} onChange={(e) => setCat(c, { station: e.target.value })}>
              {['KITCHEN', 'BAR', 'PASTRY'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            {canEdit && <Button size="sm" variant="danger" onClick={() => window.confirm('Remove this whole category?') && setCats(tpl.categories.filter((_, i) => i !== c))}>Remove category</Button>}
          </div>
          {cat.items.map((dish, d) => (
            <div key={d} className="grid grid-cols-2 gap-2 border-t border-zinc-800 pt-2 md:grid-cols-6">
              {text(dish.nameEn, (v) => setDish(c, d, { nameEn: v }), 'Dish (English)')}
              {text(dish.nameGu, (v) => setDish(c, d, { nameGu: v }), 'ગુજરાતી')}
              {text(dish.nameHi, (v) => setDish(c, d, { nameHi: v }), 'हिन्दी')}
              {text(dish.price, (v) => setDish(c, d, { price: v }), 'Price ₹', 'number')}
              <label className="flex items-center gap-2 text-sm text-zinc-200">
                <input type="checkbox" checked={dish.isVeg !== false} disabled={!canEdit} onChange={(e) => setDish(c, d, { isVeg: e.target.checked })} /> Veg
              </label>
              {canEdit && <Button size="sm" variant="danger" onClick={() => setCat(c, { items: cat.items.filter((_, i) => i !== d) })}>Remove</Button>}
            </div>
          ))}
          {canEdit && <Button size="sm" onClick={() => setCat(c, { items: [...cat.items, { ...newDish }] })}>Add dish</Button>}
        </Card>
      ))}
      {tpl && canEdit && (
        <div className="flex gap-2">
          <Button size="sm" onClick={() => setCats([...tpl.categories, { nameEn: '', nameGu: '', nameHi: '', station: 'KITCHEN', items: [] }])}>Add category</Button>
          <Button size="sm" variant="primary" disabled={busy} onClick={save}>Save template</Button>
        </div>
      )}
    </div>
  );
}
