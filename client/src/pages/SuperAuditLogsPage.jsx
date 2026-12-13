import { useCallback, useEffect, useState } from 'react';
import { ScrollText, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { superApi } from '../store/useSuperAuthStore';
import { Card, Badge, Button } from '../components/ui';

export default function SuperAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [actionFilter, setActionFilter] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (actionFilter.trim()) params.set('action', actionFilter.trim());
      const res = await superApi.get(`/super/audit-logs?${params.toString()}`);
      setLogs(res.data.data.logs || []);
      setTotalPages(res.data.data.pagination?.totalPages || 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-5">
      <Card glow className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ScrollText className="h-5 w-5 text-accent" />
          <div>
            <h1 className="text-lg font-extrabold text-white">Append-Only Super Admin Audit Logs</h1>
            <p className="text-xs text-zinc-400">
              Immutable platform log of logins, 2FA events, team actions, and tenant mutations
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={actionFilter}
              onChange={(e) => {
                setPage(1);
                setActionFilter(e.target.value);
              }}
              placeholder="Filter action (e.g. SUPER_LOGIN_SUCCESS)"
              className="h-9 rounded-xl bg-surface-2 border border-border-subtle pl-8 pr-3 text-xs text-white"
            />
          </div>
        </div>
      </Card>

      <div className="space-y-2.5">
        {loading ? (
          <Card className="p-6 text-xs text-zinc-400">Loading audit logs...</Card>
        ) : logs.length === 0 ? (
          <Card className="p-6 text-xs text-zinc-400">No audit log entries match this filter.</Card>
        ) : (
          logs.map((log) => (
            <Card key={log._id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="orange">{log.action}</Badge>
                  <Badge tone="zinc">{log.superRole}</Badge>
                  <span className="font-bold text-white">{log.actorEmail || 'system'}</span>
                </div>
                {log.note && <p className="text-zinc-300">{log.note}</p>}
                <p className="text-[11px] text-zinc-500 font-mono">
                  IP: {log.ip || 'n/a'} {log.targetRestaurantId ? `• Target: ${log.targetRestaurantId}` : ''}
                </p>
              </div>
              <div className="text-[11px] text-zinc-400 shrink-0">
                {new Date(log.timestamp || log.createdAt).toLocaleString()}
              </div>
            </Card>
          ))
        )}
      </div>

      <div className="flex items-center justify-between pt-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          Previous
        </Button>
        <span className="text-xs text-zinc-400">
          Page {page} of {totalPages}
        </span>
        <Button
          size="sm"
          variant="secondary"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
