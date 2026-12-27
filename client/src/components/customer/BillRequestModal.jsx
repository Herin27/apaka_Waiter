import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import { Button, Drawer } from '../ui';

const box = 'w-full rounded-xl border border-zinc-700 bg-zinc-900 p-3 text-base text-white';
const pick = (on) => `rounded-xl border p-3 font-bold text-white ${on ? 'border-accent bg-accent/20' : 'border-zinc-700'}`;

export default function BillRequestModal({ open, onClose, onSent }) {
  const [wantsTip, setWantsTip] = useState(false);
  const [tip, setTip] = useState('');
  const [method, setMethod] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const amount = wantsTip ? Number(tip) : 0;
    if (wantsTip && !(amount >= 1 && amount <= 10000)) return toast.error('Enter a tip between ₹1 and ₹10,000');
    if (phone && phone.length !== 10) return toast.error('Enter a 10 digit mobile number');
    if (!method) return toast.error('Choose how you will pay');
    setBusy(true);
    try {
      await api.post('/public/payments/pay-at-counter', { tipAmount: amount, method, phone });
      // Also ring the waiter. A recent call may still be cooling down, which is fine.
      await api.post('/public/calls', { type: 'BILL' }).catch(() => {});
      toast.success('Done! Your waiter is bringing the bill.');
      onSent?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not ask for the bill');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={open} onClose={onClose} title="Get your bill">
      <div className="space-y-4">
        <p className="font-bold text-white">Would you like to add a tip?</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={pick(!wantsTip)} onClick={() => setWantsTip(false)}>No, thanks</button>
          <button type="button" className={pick(wantsTip)} onClick={() => setWantsTip(true)}>Yes</button>
        </div>
        {wantsTip && (
          <>
            <div className="grid grid-cols-3 gap-2">
              {[20, 50, 100].map((n) => (
                <button key={n} type="button" className={pick(Number(tip) === n)} onClick={() => setTip(String(n))}>₹{n}</button>
              ))}
            </div>
            <input className={box} type="number" inputMode="numeric" min="1" placeholder="Or type your amount ₹" value={tip} onChange={(e) => setTip(e.target.value)} />
          </>
        )}
        <p className="font-bold text-white">How will you pay?</p>
        <div className="grid grid-cols-3 gap-2">
          {['CASH', 'UPI', 'CARD'].map((m) => (
            <button key={m} type="button" className={pick(method === m)} onClick={() => setMethod(m)}>{m}</button>
          ))}
        </div>
        <label className="block text-sm text-zinc-300">
          Mobile number for WhatsApp bill (optional)
          <input className={box} type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(-10))} />
        </label>
        <Button variant="primary" className="w-full" disabled={busy} onClick={send}>Ask for Bill</Button>
      </div>
    </Drawer>
  );
}
