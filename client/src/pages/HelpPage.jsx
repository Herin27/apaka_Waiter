import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { Button } from '../components/ui';

const box = 'w-full rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-white';

export default function HelpPage() {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [tickets, setTickets] = useState([]);
  const load = () => api.get('/support/tickets').then((r) => setTickets(r.data.data.tickets)).catch(() => {});
  useEffect(() => { load(); }, []);

  const send = () => api.post('/support/tickets', { subject, message })
    .then(() => { toast.success('Sent to support'); setSubject(''); setMessage(''); load(); })
    .catch((e) => toast.error(e.response?.data?.message || 'Could not send'));

  return (
    <div className="max-w-2xl space-y-3">
      <h1 className="text-xl font-black text-white">Help and Support</h1>
      <input className={box} placeholder="What is the problem?" value={subject} onChange={(e) => setSubject(e.target.value)} />
      <textarea className={box} rows="4" placeholder="Explain it here" value={message} onChange={(e) => setMessage(e.target.value)} />
      <Button variant="primary" disabled={!subject.trim() || !message.trim()} onClick={send}>Send</Button>
      {tickets.map((t) => (
        <div key={t._id} className="rounded-xl border border-zinc-700 p-3 text-sm text-zinc-200">
          <b>{t.subject}</b> · {t.status}
          <p>{t.message}</p>
          {(t.replies || []).filter((r) => !r.isInternal).map((r) => <p key={r._id} className="text-accent">{r.message}</p>)}
        </div>
      ))}
    </div>
  );
}
