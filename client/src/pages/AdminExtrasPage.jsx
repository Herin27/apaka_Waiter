import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FontAwesomeIcon as Icon } from '@fortawesome/react-fontawesome';
import { faCalendarCheck, faTv, faBullhorn, faExpand, faPaperPlane } from '@fortawesome/free-solid-svg-icons';
import api from '../api/axios';
import { Button } from '../components/ui';

const box = 'rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-sm text-white';
const TABS = [
  ['book', faCalendarCheck, 'Table Booking', 'Write down guests who are waiting or booked.'],
  ['token', faTv, 'Token Screen', 'Show on a TV which orders are ready.'],
  ['offer', faBullhorn, 'WhatsApp Offer', 'Write one message and send it to your customers one by one.'],
];
const blank = { name: '', phone: '', people: 2, at: '' };
const wa = (phone, text) => {
  let n = String(phone).replace(/\D/g, '');
  if (n.length === 10) n = `91${n}`;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
};
const when = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

export default function AdminExtrasPage() {
  const [tab, setTab] = useState('book');
  const [form, setForm] = useState(blank);
  const [bookings, setBookings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [message, setMessage] = useState('Hello {name}, we have a special offer for you this week!');
  const screen = useRef(null);

  const fail = (e) => toast.error(e.response?.data?.message || 'Something went wrong');
  const load = () => {
    if (tab === 'book') api.get('/extras/bookings').then((r) => setBookings(r.data.data.bookings)).catch(fail);
    if (tab === 'token') api.get('/extras/tokens').then((r) => setOrders(r.data.data.orders)).catch(fail);
    if (tab === 'offer') api.get('/customers').then((r) => setCustomers(r.data.data.customers || [])).catch(fail);
  };
  useEffect(() => {
    load();
    if (tab !== 'token') return undefined;
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [tab]);

  const save = () => api.post('/extras/bookings', form).then(() => { toast.success('Booking saved'); setForm(blank); load(); }).catch(fail);
  const mark = (id, status) => api.patch(`/extras/bookings/${id}`, { status }).then(load).catch(fail);
  const field = (key, placeholder, type = 'text') => (
    <input className={box} type={type} placeholder={placeholder} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {TABS.map(([key, icon, title]) => (
          <button key={key} type="button" onClick={() => setTab(key)} className={`rounded-2xl border p-4 ${tab === key ? 'border-accent bg-accent/15' : 'border-zinc-700'}`}>
            <Icon icon={icon} className="h-7 w-7 text-accent" />
            <p className="mt-2 text-sm font-bold text-white">{title}</p>
          </button>
        ))}
      </div>
      <p className="rounded-lg bg-zinc-800 p-3 text-sm text-zinc-200">{TABS.find((t) => t[0] === tab)[3]}</p>

      {tab === 'book' && (
        <>
          <div className="flex flex-wrap gap-2">
            {field('name', 'Guest name')}
            {field('phone', 'Mobile number', 'tel')}
            {field('people', 'People', 'number')}
            {field('at', 'Time', 'datetime-local')}
            <Button size="sm" variant="primary" onClick={save}>Save</Button>
          </div>
          {bookings.map((b) => (
            <div key={b._id} className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-700 p-3 text-sm text-white">
              <span className="mr-auto">{b.name} · {b.people} people · {when(b.at)}</span>
              <a className="text-accent" target="_blank" rel="noreferrer" href={wa(b.phone, `Hello ${b.name}, your table booking for ${when(b.at)} is noted.`)}>
                <Icon icon={faPaperPlane} /> WhatsApp
              </a>
              <Button size="sm" variant="primary" onClick={() => mark(b._id, 'SEATED')}>Seated</Button>
              <Button size="sm" variant="danger" onClick={() => mark(b._id, 'CANCELLED')}>Cancel</Button>
            </div>
          ))}
          {!bookings.length && <p className="text-sm text-zinc-400">No one is waiting.</p>}
        </>
      )}

      {tab === 'token' && (
        <>
          <Button size="sm" onClick={() => screen.current?.requestFullscreen?.()}><Icon icon={faExpand} /> Full screen</Button>
          <div ref={screen} className="grid grid-cols-2 gap-4 bg-zinc-950 p-4">
            {[['Preparing', ['CONFIRMED', 'PREPARING'], 'text-amber-400'], ['Ready', ['READY'], 'text-green-400']].map(([title, statuses, color]) => (
              <div key={title}>
                <h2 className={`text-2xl font-black ${color}`}>{title}</h2>
                {orders.filter((o) => statuses.includes(o.status)).map((o) => (
                  <p key={o._id} className="mt-2 text-3xl font-black text-white">{o.orderNo}</p>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'offer' && (
        <>
          <textarea className={`${box} w-full`} rows="3" value={message} onChange={(e) => setMessage(e.target.value)} />
          <p className="text-xs text-zinc-400">{'{name}'} becomes the customer’s name. Send only to customers who agreed to receive offers.</p>
          {customers.map((c) => (
            <div key={c._id} className="flex justify-between rounded-xl border border-zinc-700 p-3 text-sm text-white">
              <span>{c.name || 'Guest'} · {c.phone}</span>
              <a className="text-accent" target="_blank" rel="noreferrer" href={wa(c.phone, message.replaceAll('{name}', c.name || 'Guest'))}>
                <Icon icon={faPaperPlane} /> Send
              </a>
            </div>
          ))}
          {!customers.length && <p className="text-sm text-zinc-400">No customers saved yet.</p>}
        </>
      )}
    </div>
  );
}
