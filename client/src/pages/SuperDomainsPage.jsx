import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { superApi, useSuperAuthStore } from '../store/useSuperAuthStore';
import { Button, Card, Input } from '../components/ui';

const fail = (e) => toast.error(e.response?.data?.message || 'Something went wrong');

export default function SuperDomainsPage() {
  const canEdit = useSuperAuthStore((s) => (s.superUser?.superRole || 'OWNER') === 'OWNER');
  const [hotels, setHotels] = useState([]);
  const [target, setTarget] = useState('');
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState({});
  const [busy, setBusy] = useState('');
  const load = () => superApi.get('/super/domains').then((r) => { setHotels(r.data.data.hotels); setTarget(r.data.data.target); }).catch(fail);
  useEffect(() => { load(); }, []);

  const save = (id) => superApi.patch(`/super/domains/${id}`, { domain: drafts[id] }).then(() => { toast.success('Saved'); setDrafts({ ...drafts, [id]: undefined }); load(); }).catch(fail);
  const verify = async (id) => {
    setBusy(id);
    try {
      const r = await superApi.post(`/super/restaurants/${id}/verify-domain`);
      if (r.data.data.verified) toast.success('Domain verified');
      else toast.error(r.data.data.message || 'The CNAME points somewhere else');
      load();
    } catch (e) {
      fail(e);
    }
    setBusy('');
  };

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-extrabold text-white">Custom domains</h1>
      <Card className="p-4 text-sm text-zinc-200">
        <p>1. Save the hotel’s domain, for example <b>menu.hotelname.com</b>.</p>
        <p>2. At the domain company, add a <b>CNAME</b> record pointing to <b>{target}</b>.</p>
        <p>3. Wait, then press Check. The domain must also be added in your web hosting before it opens the app.</p>
      </Card>
      <Input placeholder="Search hotel" value={search} onChange={(e) => setSearch(e.target.value)} />
      {hotels.filter((h) => h.name.toLowerCase().includes(search.toLowerCase())).map((h) => (
        <Card key={h.id} className="p-4 space-y-2 text-sm text-zinc-200">
          <p><b className="text-white">{h.name}</b> · {!h.domain ? 'No domain' : h.verified ? <span className="text-emerald-400">Verified</span> : <span className="text-amber-400">Not verified</span>}</p>
          <div className="flex flex-wrap gap-2">
            <Input placeholder="menu.hotelname.com" disabled={!canEdit} value={drafts[h.id] ?? h.domain} onChange={(e) => setDrafts({ ...drafts, [h.id]: e.target.value })} />
            {canEdit && <Button size="sm" disabled={drafts[h.id] === undefined} onClick={() => save(h.id)}>Save</Button>}
            {canEdit && h.domain && <Button size="sm" variant="primary" disabled={busy === h.id} onClick={() => verify(h.id)}>Check</Button>}
          </div>
        </Card>
      ))}
    </div>
  );
}
