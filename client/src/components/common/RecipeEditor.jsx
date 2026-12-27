import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import { Button } from '../ui';

const box = 'rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-sm text-white';

export default function RecipeEditor({ ingredients }) {
  const [dishes, setDishes] = useState([]);
  const [id, setId] = useState('');
  const [rows, setRows] = useState([]);

  useEffect(() => {
    api.get('/menu-items?limit=500').then((r) => setDishes(r.data.data.items || [])).catch(() => {});
  }, []);

  const pick = (value) => {
    setId(value);
    setRows(dishes.find((d) => d._id === value)?.recipe || []);
  };
  const change = (i, patch) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));

  const save = async () => {
    if (rows.some((r) => !r.ingredientId || !(Number(r.qtyPerServing) >= 0.001))) {
      return toast.error('Choose an ingredient and quantity in every row');
    }
    try {
      const res = await api.patch(`/inventory/recipe/${id}`, { recipe: rows });
      setDishes(dishes.map((d) => (d._id === id ? { ...d, recipe: res.data.data.item.recipe } : d)));
      toast.success('Recipe saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save');
    }
  };

  return (
    <div className="mt-6 space-y-2 rounded-xl border border-zinc-700 p-4">
      <h2 className="font-bold text-white">Dish recipes (used to reduce stock)</h2>
      <select className={box} value={id} onChange={(e) => pick(e.target.value)}>
        <option value="">Choose a dish</option>
        {dishes.map((d) => <option key={d._id} value={d._id}>{d.name.en}{d.recipe?.length ? ' ✓' : ''}</option>)}
      </select>
      {id && rows.map((r, i) => (
        <div key={i} className="flex flex-wrap gap-2">
          <select className={box} value={r.ingredientId} onChange={(e) => change(i, { ingredientId: e.target.value })}>
            <option value="">Ingredient</option>
            {ingredients.map((g) => <option key={g._id} value={g._id}>{g.name} ({g.unit})</option>)}
          </select>
          <input className={box} type="number" step="0.001" placeholder="Qty per plate" value={r.qtyPerServing} onChange={(e) => change(i, { qtyPerServing: e.target.value })} />
          <Button size="sm" variant="danger" onClick={() => setRows(rows.filter((_, n) => n !== i))}>Remove</Button>
        </div>
      ))}
      {id && (
        <div className="flex gap-2">
          <Button size="sm" onClick={() => setRows([...rows, { ingredientId: '', qtyPerServing: '' }])}>Add ingredient</Button>
          <Button size="sm" variant="primary" onClick={save}>Save recipe</Button>
        </div>
      )}
    </div>
  );
}
