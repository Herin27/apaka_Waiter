import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { Card, Badge } from '../components/ui';

export default function AdminAccessLogPage() {
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    api
      .get('/admin/access-logs')
      .then((res) => setLogs(res.data.data.logs || []))
      .catch(() => toast.error('Failed to load platform access log'));
  }, []);

  return (
    <div className="space-y-5">
      <Card glow className="p-5 flex items-center gap-3">
        <ShieldCheck className="h-5 w-5 text-accent" />
        <div>
          <h1 className="text-lg font-extrabold text-white">Platform Access Log</h1>
          <p className="text-xs text-zinc-400">
            Transparency log showing when HeryxStudio support inspected your hotel data &amp; why
          </p>
        </div>
      </Card>

      <div className="space-y-2">
        {logs.length === 0 ? (
          <Card className="p-5 text-xs text-zinc-400">No HeryxStudio data access recorded yet.</Card>
        ) : (
          logs.map((l) => (
            <Card key={l._id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Badge tone="orange">{l.mode}</Badge>
                  <span className="font-bold text-white">{l.section}</span>
                  <span className="text-zinc-400">by {l.actorEmail || 'HeryxStudio'}</span>
                </div>
                {l.reason && <p className="text-zinc-300">Reason: {l.reason}</p>}
              </div>
              <span className="text-[11px] text-zinc-400">
                {new Date(l.accessedAt).toLocaleString()}
              </span>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
