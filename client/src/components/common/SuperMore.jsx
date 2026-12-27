import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { superApi } from '../../store/useSuperAuthStore';
import { Button, Card, Input } from '../ui';

const fail = (e) => toast.error(e.response?.data?.message || 'Something went wrong');
const select = 'rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-xs text-white';
const useList = (url, key) => {
  const [list, setList] = useState([]);
  const load = () => superApi.get(url).then((r) => setList(r.data.data[key] || [])).catch(fail);
  useEffect(() => { load(); }, []);
  return [list, load];
};
const Box = ({ title, children }) => (
  <Card className="p-5 space-y-3">
    <h2 className="font-extrabold text-white">{title}</h2>
    {children}
  </Card>
);
const Row = ({ text, children }) => (
  <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800 pb-2 text-sm text-zinc-200">
    <span className="mr-auto">{text}</span>
    {children}
  </div>
);

export function TeamList() {
  const [members, load] = useList('/super/team', 'members');
  const update = (id, body) => superApi.patch(`/super/team/${id}`, body).then(load).catch(fail);
  return (
    <Box title="Team members">
      <Button size="sm" onClick={load}>Refresh</Button>
      {members.map((m) => (
        <Row key={m._id} text={`${m.name} · ${m.email}${m.isActive === false ? ' (disabled)' : ''}`}>
          <select className={select} value={m.superRole || 'OWNER'} onChange={(e) => update(m._id, { superRole: e.target.value })}>
            {['OWNER', 'FINANCE', 'SUPPORT'].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <Button size="sm" onClick={() => window.confirm(`Change access for ${m.email}?`) && update(m._id, { isActive: m.isActive === false })}>
            {m.isActive === false ? 'Enable' : 'Disable'}
          </Button>
        </Row>
      ))}
    </Box>
  );
}

export function AnnouncementList() {
  const [list, load] = useList('/super/announcements', 'announcements');
  return (
    <Box title="Published announcements">
      <Button size="sm" onClick={load}>Refresh</Button>
      {list.map((a) => (
        <Row key={a._id} text={`${a.title}: ${a.message}`}>
          <Button size="sm" onClick={() => superApi.patch(`/super/announcements/${a._id}/toggle`).then(load).catch(fail)}>{a.isActive ? 'Turn off' : 'Turn on'}</Button>
          <Button size="sm" variant="danger" onClick={() => window.confirm('Delete this announcement?') && superApi.delete(`/super/announcements/${a._id}`).then(load).catch(fail)}>Delete</Button>
        </Row>
      ))}
    </Box>
  );
}

export function LeadList() {
  const [leads, load] = useList('/super/leads', 'leads');
  return (
    <Box title="Demo requests (new customers)">
      {!leads.length && <p className="text-sm text-zinc-400">No demo requests yet.</p>}
      {leads.map((l) => (
        <Row key={l._id} text={`${l.restaurantName} · ${l.name} · ${l.phone || l.email} · ${l.tablesCount} tables`}>
          <select className={select} value={l.status} onChange={(e) => superApi.patch(`/super/leads/${l._id}`, { status: e.target.value }).then(load).catch(fail)}>
            {['NEW', 'CONTACTED', 'CONVERTED'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Row>
      ))}
    </Box>
  );
}

export function NewPlan() {
  const blank = { name: '', code: '', priceMonthly: '', priceYearly: '', setupFee: '', maxTables: 10, maxStaff: 10 };
  const [f, setF] = useState(blank);
  const field = (key, label, type = 'number') => <Input label={label} type={type} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />;
  const save = () => {
    if (!f.name || !f.code || f.priceMonthly === '') return toast.error('Name, code and monthly price are needed');
    const { maxTables, maxStaff, priceYearly, setupFee, ...rest } = f;
    return superApi
      .post('/super/plans', { ...rest, priceYearly: priceYearly || undefined, setupFee: Number(setupFee || 0), limits: { maxTables: Number(maxTables), maxStaff: Number(maxStaff) } })
      .then(() => { toast.success('Plan created. Reload to see it above.'); setF(blank); })
      .catch(fail);
  };
  return (
    <Box title="Create a new plan">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {field('name', 'Plan name', 'text')}
        {field('code', 'Code', 'text')}
        {field('priceMonthly', 'Monthly ₹')}
        {field('priceYearly', 'Yearly ₹')}
        {field('setupFee', 'Setup fee ₹')}
        {field('maxTables', 'Max tables')}
        {field('maxStaff', 'Max staff')}
      </div>
      <Button size="sm" variant="primary" onClick={save}>Create plan</Button>
    </Box>
  );
}

export function CancelHotel() {
  const { id } = useParams();
  const [reason, setReason] = useState('');
  const cancel = () => {
    if (!window.confirm('Cancel this hotel’s account?')) return;
    superApi.post(`/super/restaurants/${id}/cancel`, { reason }).then(() => { toast.success('Hotel cancelled'); setReason(''); }).catch(fail);
  };
  return (
    <Box title="Cancel this hotel">
      <Input label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      <Button size="sm" variant="danger" disabled={reason.trim().length < 5} onClick={cancel}>Cancel account</Button>
    </Box>
  );
}
