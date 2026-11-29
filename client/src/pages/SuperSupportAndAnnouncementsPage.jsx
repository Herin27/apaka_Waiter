import { useCallback, useEffect, useState } from "react";
import { LifeBuoy, Megaphone, Send, Trash2, Power } from "lucide-react";
import toast from "react-hot-toast";
import { superApi } from "../store/useSuperAuthStore";
import { Button, Card, Badge, Input } from "../components/ui";

export default function SuperSupportAndAnnouncementsPage() {
  const [tickets, setTickets] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [replyText, setReplyText] = useState({});
  const [annForm, setAnnForm] = useState({
    title: "",
    message: "",
    level: "INFO",
  });

  const loadData = useCallback(async () => {
    try {
      const q = statusFilter ? `?status=${statusFilter}` : "";
      const [tRes, aRes] = await Promise.all([
        superApi.get(`/super/support-tickets${q}`),
        superApi.get("/super/announcements"),
      ]);
      setTickets(tRes.data.data.tickets || []);
      setAnnouncements(aRes.data.data.announcements || []);
    } catch {
      toast.error("Failed to load support & announcements");
    }
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePublishAnnouncement = async (e) => {
    e.preventDefault();
    try {
      await superApi.post("/super/announcements", annForm);
      toast.success("Platform announcement published");
      setAnnForm({ title: "", message: "", level: "INFO" });
      loadData();
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to publish announcement",
      );
    }
  };

  const handleToggleAnnouncement = async (id) => {
    try {
      await superApi.patch(`/super/announcements/${id}/toggle`);
      toast.success("Announcement status updated");
      loadData();
    } catch {
      toast.error("Failed to update announcement");
    }
  };

  const handleDeleteAnnouncement = async (id) => {
    try {
      await superApi.delete(`/super/announcements/${id}`);
      toast.success("Announcement deleted");
      loadData();
    } catch {
      toast.error("Failed to delete announcement");
    }
  };

  const handleReplyTicket = async (ticketId, nextStatus) => {
    try {
      await superApi.patch(`/super/support-tickets/${ticketId}`, {
        message: replyText[ticketId] || "",
        ...(nextStatus ? { status: nextStatus } : {}),
      });
      toast.success("Ticket updated");
      setReplyText((p) => ({ ...p, [ticketId]: "" }));
      loadData();
    } catch {
      toast.error("Failed to update ticket");
    }
  };

  return (
    <div className="space-y-6">
      {/* Publish Announcement */}
      <Card glow className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-accent" />
          <h1 className="text-lg font-extrabold text-white">
            Platform Announcements &amp; Support Center
          </h1>
        </div>

        <form
          onSubmit={handlePublishAnnouncement}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          <Input
            label="Announcement Title *"
            required
            placeholder="Scheduled Maintenance / New Feature"
            value={annForm.title}
            onChange={(e) =>
              setAnnForm((p) => ({ ...p, title: e.target.value }))
            }
          />
          <Input
            label="Banner Message *"
            required
            placeholder="Message displayed to all hotel dashboards..."
            value={annForm.message}
            onChange={(e) =>
              setAnnForm((p) => ({ ...p, message: e.target.value }))
            }
          />
          <div className="flex items-end gap-2">
            <select
              value={annForm.level}
              onChange={(e) =>
                setAnnForm((p) => ({ ...p, level: e.target.value }))
              }
              className="h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 text-xs font-bold text-white"
            >
              <option value="INFO">INFO</option>
              <option value="WARNING">WARNING</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
            <Button type="submit" variant="primary" size="sm" className="h-10">
              Publish
            </Button>
          </div>
        </form>

        {announcements.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-border-subtle text-xs">
            <p className="font-bold text-zinc-300">
              Published Announcements ({announcements.length})
            </p>
            {announcements.map((a) => (
              <div
                key={a._id}
                className="rounded-xl bg-surface-2 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        a.level === "CRITICAL"
                          ? "red"
                          : a.level === "WARNING"
                            ? "amber"
                            : "orange"
                      }
                    >
                      {a.level}
                    </Badge>
                    <Badge tone={a.isActive ? "green" : "zinc"}>
                      {a.isActive ? "Live" : "Paused"}
                    </Badge>
                    <strong className="text-white">{a.title}</strong>
                  </div>
                  <p className="text-zinc-400 mt-0.5">{a.message}</p>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleToggleAnnouncement(a._id)}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {a.isActive ? "Pause" : "Activate"}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => handleDeleteAnnouncement(a._id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Support Tickets */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LifeBuoy className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-extrabold text-white">
              Hotel Support Tickets ({tickets.length})
            </h2>
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-xl bg-surface-2 border border-border-subtle px-3 text-xs font-bold text-white"
          >
            <option value="">All Tickets</option>
            <option value="OPEN">OPEN</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="RESOLVED">RESOLVED</option>
          </select>
        </div>

        {tickets.length === 0 ? (
          <p className="text-xs text-zinc-400">
            No support tickets match this filter.
          </p>
        ) : (
          <div className="space-y-3">
            {tickets.map((t) => (
              <div
                key={t._id}
                className="rounded-2xl bg-surface-2 p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-white">
                      {t.subject}
                    </span>
                    <Badge
                      tone={
                        t.status === "RESOLVED"
                          ? "green"
                          : t.status === "IN_PROGRESS"
                            ? "orange"
                            : "amber"
                      }
                    >
                      {t.status}
                    </Badge>
                    <span className="text-zinc-400">
                      • {t.restaurantId?.name || "Hotel"}
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleReplyTicket(t._id, "IN_PROGRESS")}
                    >
                      In Progress
                    </Button>
                    <Button
                      size="sm"
                      variant="success"
                      onClick={() => handleReplyTicket(t._id, "RESOLVED")}
                    >
                      Resolve
                    </Button>
                  </div>
                </div>
                <p className="text-zinc-300">{t.message}</p>

                {Array.isArray(t.replies) && t.replies.length > 0 && (
                  <div className="space-y-1.5 pl-3 border-l-2 border-accent/40">
                    {t.replies.map((r, i) => (
                      <div
                        key={i}
                        className="rounded-lg bg-surface-1 px-3 py-1.5"
                      >
                        <span className="font-bold text-accent">
                          {r.senderRole}:{" "}
                        </span>
                        <span className="text-zinc-200">{r.message}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={replyText[t._id] || ""}
                    onChange={(e) =>
                      setReplyText((p) => ({ ...p, [t._id]: e.target.value }))
                    }
                    placeholder="Write a reply to hotel..."
                    className="flex-1 h-9 rounded-xl bg-surface-1 border border-border-subtle px-3 text-xs text-white"
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => handleReplyTicket(t._id)}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Reply
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
