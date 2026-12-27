import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { superApi } from '../store/useSuperAuthStore';
import { Card } from '../components/ui';

const rs = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
const Chart = ({ title, data, bars, format }) => (
  <Card className="p-4">
    <h2 className="mb-3 font-extrabold text-white">{title}</h2>
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data}>
        <XAxis dataKey="label" stroke="#a1a1aa" fontSize={11} />
        <YAxis stroke="#a1a1aa" fontSize={11} allowDecimals={false} width={60} />
        <Tooltip formatter={format} contentStyle={{ background: '#18181b', border: '1px solid #3f3f46' }} />
        <Legend />
        {bars.map(([key, name, color]) => <Bar key={key} dataKey={key} name={name} fill={color} />)}
      </BarChart>
    </ResponsiveContainer>
  </Card>
);

export default function SuperEarningsPage() {
  const [months, setMonths] = useState(null);
  useEffect(() => {
    superApi.get('/super/earnings').then((r) => setMonths(r.data.data.months)).catch((e) => toast.error(e.response?.data?.message || 'Could not load'));
  }, []);
  if (!months) return <p className="text-zinc-400">Loading…</p>;
  const now = months[months.length - 1];

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-extrabold text-white">Earnings: last 12 months</h1>
      <div className="grid grid-cols-3 gap-3">
        {[['Received this month', rs(now.income)], ['New hotels', now.added], ['Hotels lost', now.lost]].map(([label, value]) => (
          <Card key={label} className="p-4"><p className="text-xs text-zinc-400">{label}</p><p className="text-xl font-black text-white">{value}</p></Card>
        ))}
      </div>
      <Chart title="Money received (paid invoices, with GST)" data={months} bars={[['income', 'Received ₹', '#E8591A']]} format={rs} />
      <Chart title="New and lost hotels" data={months} bars={[['added', 'New', '#22c55e'], ['lost', 'Lost', '#ef4444']]} />
    </div>
  );
}
