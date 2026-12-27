import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { superApi, useSuperAuthStore } from '../store/useSuperAuthStore';
import { Button, Card, Input } from '../components/ui';

const FIELDS = [
  ['companyName', 'Company name'], ['gstin', 'GSTIN'], ['address', 'Address'],
  ['bankDetails', 'Bank name, account number, IFSC'], ['upiId', 'UPI ID'],
  ['supportPhone', 'Support phone'], ['supportEmail', 'Support email'],
  ['supportWhatsapp', 'WhatsApp link (https://wa.me/91…)'], ['invoicePrefix', 'Invoice prefix'],
  ['invoiceLeadDays', 'Make invoice this many days before due', 'number'],
  ['defaultGraceDays', 'Grace days after due date', 'number'],
];
const DUMMY = ['50200000000000', '98250-00000', '919825000000', 'HDFC0000001', 'heryxstudio@okaxis'];

export default function SuperCompanyPage() {
  const canEdit = useSuperAuthStore((s) => (s.superUser?.superRole || 'OWNER') === 'OWNER');
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const fail = (e) => toast.error(e.response?.data?.message || 'Something went wrong');

  useEffect(() => { superApi.get('/super/platform-settings').then((r) => setForm(r.data.data.settings)).catch(fail); }, []);
  if (!form) return <p className="text-zinc-400">Loading…</p>;

  const dummy = FIELDS.filter(([k]) => DUMMY.some((d) => String(form[k] ?? '').includes(d)));
  const save = () => {
    setBusy(true);
    const body = Object.fromEntries([...FIELDS.map(([k]) => [k, form[k]]), ['autoSuspendEnabled', form.autoSuspendEnabled]]);
    superApi.patch('/super/platform-settings', body).then(() => toast.success('Saved')).catch(fail).finally(() => setBusy(false));
  };

  return (
    <Card className="p-5 space-y-4 max-w-3xl">
      <h1 className="text-lg font-extrabold text-white">Company settings (printed on hotel invoices)</h1>
      {dummy.length > 0 && <p className="rounded-lg bg-red-500/15 p-3 text-sm text-red-300">Sample values are still here. Change: {dummy.map(([, l]) => l).join(', ')}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(([key, label, type]) => (
          <Input key={key} label={label} type={type || 'text'} disabled={!canEdit} value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
        ))}
      </div>
      <label className="flex gap-2 text-sm text-zinc-200">
        <input type="checkbox" disabled={!canEdit} checked={Boolean(form.autoSuspendEnabled)} onChange={(e) => setForm({ ...form, autoSuspendEnabled: e.target.checked })} />
        Pause hotels automatically when payment is overdue
      </label>
      {canEdit && <Button variant="primary" disabled={busy} onClick={save}>Save</Button>}
    </Card>
  );
}
