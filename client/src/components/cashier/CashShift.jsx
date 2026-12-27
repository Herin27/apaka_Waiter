import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import { Button, Input } from '../ui';

export default function CashShift() {
  const [data, setData] = useState(null);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  const load = () => api.get('/shifts/current').then((r) => setData(r.data.data)).catch(() => {});
  useEffect(() => { load(); }, []);

  const send = async (path, extra) => {
    try {
      const r = await api.post(`/shifts/${path}`, { amount, ...extra });
      const diff = r.data.data?.difference;
      toast.success(diff === undefined ? 'Saved' : `Shift closed. Difference: ₹${diff.toFixed(2)}`);
      setAmount('');
      setReason('');
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed');
    }
  };

  if (!data) return null;
  return (
    <div className="mb-4 flex flex-wrap items-end gap-2 rounded-xl border border-zinc-700 p-3">
      <p className="w-full text-sm font-bold">
        {data.shift ? `Cash drawer open. Expected: ₹${data.expectedCash}` : 'Cash drawer closed'}
      </p>
      <Input type="number" min="0" placeholder="Amount ₹" value={amount} onChange={(e) => setAmount(e.target.value)} />
      {data.shift ? (
        <>
          <Input placeholder="Reason for cash in/out" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button size="sm" onClick={() => send('movement', { type: 'IN', reason })}>Cash in</Button>
          <Button size="sm" onClick={() => send('movement', { type: 'OUT', reason })}>Cash out</Button>
          <Button size="sm" variant="danger" onClick={() => send('close')}>Close (amount = counted cash)</Button>
        </>
      ) : (
        <Button size="sm" variant="primary" onClick={() => send('open')}>Open shift</Button>
      )}
    </div>
  );
}
