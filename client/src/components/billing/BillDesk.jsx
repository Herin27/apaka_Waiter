import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FontAwesomeIcon as Icon } from '@fortawesome/react-fontawesome';
import { faPrint, faPaperPlane, faMoneyBill, faMobileScreen, faCreditCard, faCircleCheck, faBell } from '@fortawesome/free-solid-svg-icons';
import api from '../../api/axios';
import { useSocket } from '../../api/socket';
import { printBill, billText } from '../../utils/printSlip';
import { Button } from '../ui';

const box = 'w-full rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-white';
const METHODS = [['CASH', 'Cash', faMoneyBill], ['UPI', 'UPI', faMobileScreen], ['CARD', 'Card', faCreditCard]];
const rs = (n) => `₹${Number(n || 0).toFixed(2)}`;

export default function BillDesk() {
  const [bills, setBills] = useState([]);
  const [id, setId] = useState('');
  const [method, setMethod] = useState('');
  const [tip, setTip] = useState('');
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [why, setWhy] = useState('');
  const [askReason, setAskReason] = useState(false);

  const fail = (e) => toast.error(e.response?.data?.message || 'Something went wrong');
  const load = useCallback(() => api.get('/desk').then((r) => setBills(r.data.data.bills)).catch(fail), []);
  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);
  useSocket('payment:requested', () => { load(); toast('A table asked for the bill', { icon: '🧾' }); });
  useSocket('bill:paid', load);

  const bill = bills.find((b) => b.sessionId === id);
  const open = (b) => {
    setId(b.sessionId);
    setMethod(['CASH', 'UPI', 'CARD'].includes(b.request?.method) ? b.request.method : '');
    setTip(b.request?.tip || '');
    setAmount('');
    setPhone(b.request?.phone || '');
    setCode('');
    setWhy('');
    setAskReason(false);
  };

  const numbered = async () => (await api.post(`/desk/${id}/number`)).data.data.bill;
  const print = async (reason) => {
    try {
      const data = (await api.post(`/desk/${id}/number`, { print: true, reason: typeof reason === 'string' ? reason : '' })).data.data;
      if (data.needReason) return setAskReason(true);
      printBill(data.bill);
      setAskReason(false);
      setWhy('');
    } catch (e) {
      fail(e);
    }
    return undefined;
  };
  const coupon = async (remove) => {
    try {
      if (remove) await api.delete('/bill/remove-coupon', { data: { sessionId: id } });
      else await api.post('/bill/apply-coupon', { sessionId: id, code });
      setCode('');
      load();
    } catch (e) {
      fail(e);
    }
  };
  const send = async () => {
    const mobile = phone.replace(/\D/g, '').slice(-10);
    if (mobile.length !== 10) return toast.error('Enter the 10 digit mobile number');
    // Open the tab at once, or the browser blocks it as a popup
    const tab = window.open('', '_blank');
    try {
      const full = await numbered();
      const r = await api.post(`/desk/${id}/whatsapp`, { phone: mobile });
      if (r.data.data.sent) {
        tab?.close();
        return toast.success('Bill sent on WhatsApp');
      }
      const url = `https://wa.me/91${mobile}?text=${encodeURIComponent(billText(full))}`;
      if (tab) tab.location.href = url;
      else window.location.href = url;
      toast('Now press the Send button in WhatsApp');
    } catch (e) {
      tab?.close();
      fail(e);
    }
    return undefined;
  };
  const pay = async () => {
    setBusy(true);
    try {
      await numbered();
      const r = await api.post(`/desk/${id}/pay`, { method, tip: Number(tip || 0), amount: Number(amount || bill.due) });
      toast.success(r.data.data.full ? 'Paid. Table is free now.' : 'Part payment saved');
      if (r.data.data.full) setId('');
      setAmount('');
      setTip('');
      setMethod('');
      await load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="font-bold text-white">1. Tap the table</h2>
      <div className="grid grid-cols-3 gap-2 md:grid-cols-6">
        {bills.map((b) => (
          <button key={b.sessionId} type="button" onClick={() => open(b)} className={`rounded-xl border p-3 ${b.sessionId === id ? 'border-accent bg-accent/15' : b.request ? 'border-amber-400' : 'border-zinc-700'}`}>
            <p className="font-black text-white">{b.table}</p>
            <p className="text-xs text-zinc-300">{rs(b.due)}</p>
            {b.request && <p className="text-[11px] text-amber-400"><Icon icon={faBell} /> Wants bill</p>}
          </button>
        ))}
        {!bills.length && <p className="col-span-full text-sm text-zinc-400">No open tables.</p>}
      </div>

      {bill && (
        <div className="max-w-md space-y-3 rounded-2xl border border-zinc-700 p-4 text-sm text-zinc-200">
          <h2 className="text-lg font-black text-white">Table {bill.table}</h2>
          {bill.items.map((i, n) => (
            <div key={n} className="flex justify-between"><span>{i.qty} × {i.name}</span><span>{rs(i.qty * i.price)}</span></div>
          ))}
          <div className="space-y-1 border-t border-zinc-700 pt-2">
            <div className="flex justify-between"><span>GST</span><span>{rs(bill.cgst + bill.sgst)}</span></div>
            {bill.serviceCharge > 0 && <div className="flex justify-between"><span>Service charge</span><span>{rs(bill.serviceCharge)}</span></div>}
            {bill.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>-{rs(bill.discount)}</span></div>}
            {bill.paid > 0 && <div className="flex justify-between"><span>Already paid</span><span>{rs(bill.paid)}</span></div>}
            <div className="flex justify-between text-xl font-black text-white"><span>To pay</span><span>{rs(bill.due)}</span></div>
          </div>

          <div className="flex gap-2">
            {bill.coupon ? (
              <Button size="sm" variant="danger" onClick={() => coupon(true)}>Remove coupon {bill.coupon}</Button>
            ) : (
              <>
                <input className={box} placeholder="Coupon code" value={code} onChange={(e) => setCode(e.target.value)} />
                <Button size="sm" onClick={() => coupon(false)}>Apply</Button>
              </>
            )}
          </div>

          <h3 className="font-bold text-white">2. Give the bill</h3>
          <Button variant="primary" onClick={print}><Icon icon={faPrint} /> Print Bill</Button>
          {askReason && (
            <div className="flex gap-2">
              <input className={box} placeholder="Why print again?" value={why} onChange={(e) => setWhy(e.target.value)} />
              <Button size="sm" disabled={!why.trim()} onClick={() => print(why)}>Print copy</Button>
            </div>
          )}
          <div className="flex gap-2">
            <input className={box} type="tel" placeholder="Customer mobile" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Button size="sm" onClick={send}><Icon icon={faPaperPlane} /> WhatsApp</Button>
          </div>

          <h3 className="font-bold text-white">3. Take the money</h3>
          {bill.request && <p className="text-amber-400">Customer chose: {bill.request.method}{bill.request.tip ? `, tip ${rs(bill.request.tip)}` : ''}</p>}
          <div className="grid grid-cols-3 gap-2">
            {METHODS.map(([key, label, icon]) => (
              <button key={key} type="button" onClick={() => setMethod(key)} className={`rounded-xl border p-3 font-bold ${method === key ? 'border-accent bg-accent/15 text-white' : 'border-zinc-700'}`}>
                <Icon icon={icon} className="block mx-auto h-6 w-6 text-accent" />{label}
              </button>
            ))}
          </div>
          <label className="block">Tip (if any)
            <input className={box} type="number" min="0" value={tip} onChange={(e) => setTip(e.target.value)} />
          </label>
          <label className="block">Paying part of the bill? (leave empty for full)
            <input className={box} type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <Button variant="primary" disabled={!method || busy} onClick={pay}>
            <Icon icon={faCircleCheck} /> Received {rs(Number(amount || bill.due) + Number(tip || 0))}
          </Button>
        </div>
      )}
    </div>
  );
}
