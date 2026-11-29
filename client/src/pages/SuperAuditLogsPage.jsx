import { useCallback, useEffect, useState } from "react";
import { ScrollText, Search, Download, ChevronDown } from "lucide-react";
import toast from "react-hot-toast";
import { superApi } from "../store/useSuperAuthStore";
import { Card, Badge, Button } from "../components/ui";

export default function SuperAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (actionFilter.trim()) params.set("action", actionFilter.trim());
      if (actorFilter.trim()) params.set("actorEmail", actorFilter.trim());
      const res = await superApi.get(`/super/audit-logs?${params.toString()}`);
      setLogs(res.data.data.logs || []);
      setTotalPages(res.data.data.pagination?.totalPages || 1);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, actorFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const exportLogsCsv = () => {
    const rows = [
      ["Timestamp", "Action", "Role", "Actor", "Note", "IP"],
      ...logs.map((l) => [
        new Date(l.timestamp || l.createdAt).toISOString(),
        l.action,
        l.superRole,
        l.actorEmail || "system",
        l.note || "",
        l.ip || "",
      ]),
    ];
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `super-audit-logs-p${page}.csv`;
    a.click();
  };

  return (
    <div className="space-y-5">
      <Card
        glow
        className="p-5 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <ScrollText className="h-5 w-5 text-accent" />
          <div>
            <h1 className="text-lg font-extrabold text-white">
              Super Admin Audit Logs
            </h1>
            <p className="text-xs text-zinc-400">
              Immutable platform log of logins, trial reminders, hotel creations
              &amp; permission changes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={actionFilter}
              onChange={(e) => {
                setPage(1);
                setActionFilter(e.target.value);
              }}
              placeholder="Filter action..."
              className="h-9 rounded-xl bg-surface-2 border border-border-subtle pl-8 pr-3 text-xs text-white"
            />
          </div>
          <input
            type="text"
            value={actorFilter}
            onChange={(e) => {
              setPage(1);
              setActorFilter(e.target.value);
            }}
            placeholder="Filter actor email..."
            className="h-9 rounded-xl bg-surface-2 border border-border-subtle px-3 text-xs text-white"
          />
          <Button size="sm" variant="secondary" onClick={exportLogsCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </Card>

      <div className="space-y-2.5">
        {loading ? (
          <Card className="p-6 text-xs text-zinc-400">
            Loading audit logs...
          </Card>
        ) : logs.length === 0 ? (
          <Card className="p-6 text-xs text-zinc-400">
            No audit log entries match this filter.
          </Card>
        ) : (
          logs.map((log) => {
            const isOpen = expandedId === log._id;
            const hasDiff = Boolean(log.before || log.after);
            return (
              <Card key={log._id} className="p-4 space-y-2 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="orange">{log.action}</Badge>
                      <Badge tone="zinc">{log.superRole}</Badge>
                      <span className="font-bold text-white">
                        {log.actorEmail || "system"}
                      </span>
                    </div>
                    {log.note && <p className="text-zinc-300">{log.note}</p>}
                    <p className="text-[11px] text-zinc-500 font-mono">
                      IP: {log.ip || "n/a"}{" "}
                      {log.targetRestaurantId
                        ? `• Target: ${log.targetRestaurantId}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-zinc-400">
                      {new Date(log.timestamp || log.createdAt).toLocaleString(
                        "en-IN",
                      )}
                    </span>
                    {hasDiff && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setExpandedId(isOpen ? null : log._id)}
                      >
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
                        />
                        Details
                      </Button>
                    )}
                  </div>
                </div>

                {isOpen && hasDiff && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border-subtle font-mono text-[11px]">
                    {log.before && (
                      <div className="rounded-xl bg-surface-2 p-2.5 overflow-x-auto">
                        <span className="text-zinc-400 block mb-1">
                          Before:
                        </span>
                        <pre className="text-zinc-200">
                          {JSON.stringify(log.before, null, 2)}
                        </pre>
                      </div>
                    )}
                    {log.after && (
                      <div className="rounded-xl bg-surface-2 p-2.5 overflow-x-auto">
                        <span className="text-accent block mb-1">After:</span>
                        <pre className="text-zinc-200">
                          {JSON.stringify(log.after, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })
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
