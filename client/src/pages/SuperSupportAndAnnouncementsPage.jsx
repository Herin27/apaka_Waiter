import { useLocation } from 'react-router-dom';
import { AnnouncementList } from '../components/common/SuperMore';
import { useCallback, useEffect, useState } from 'react';
import { LifeBuoy, Megaphone, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { superApi } from '../store/useSuperAuthStore';
import { Button, Card, Badge, Input } from '../components/ui';

export default function SuperSupportAndAnnouncementsPage() {
  const onNews = useLocation().pathname.endsWith('announcements');
  const [tickets, setTickets] = useState([]);
  const [replyText, setReplyText] = useState({});
  const [annForm, setAnnForm] = useState({ title: '', message: '', level: 'INFO' });

  const loadData = useCallback(async () => {
    try {
      const res = await superApi.get('/super/support-tickets');
      setTickets(res.data.data.tickets || []);
    } catch {
      toast.error('Failed to load support tickets');
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePublishAnnouncement = async (e) => {
    e.preventDefault();
    try {
      await superApi.post('/super/announcements', annForm);
      toast.success('Platform announcement published');
      setAnnForm({ title: '', message: '', level: 'INFO' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to publish announcement');
    }
  };

  const handleReplyTicket = async (ticketId, nextStatus) => {
    try {
      await superApi.patch(`/super/support-tickets/${ticketId}`, {
        message: replyText[ticketId] || '',
        ...(nextStatus ? { status: nextStatus } : {}),
      });
      toast.success('Ticket updated');
      setReplyText((p) => ({ ...p, [ticketId]: '' }));
      loadData();
    } catch {
      toast.error('Failed to update ticket');
    }
  };

  return (
    <div className="space-y-6">
      {onNews && (<>
      <Card glow className="p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-accent" />
          <h1 className="text-lg font-extrabold text-white">Announcements &amp; Support Tickets</h1>
        </div>

        <form onSubmit={handlePublishAnnouncement} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Announcement Title *"
            required
            value={annForm.title}
            onChange={(e) => setAnnForm((p) => ({ ...p, title: e.target.value }))}
          />
          <Input
            label="Banner Message *"
            required
            value={annForm.message}
            onChange={(e) => setAnnForm((p) => ({ ...p, message: e.target.value }))}
          />
          <div className="flex items-end gap-2">
            <select
              value={annForm.level}
              onChange={(e) => setAnnForm((p) => ({ ...p, level: e.target.value }))}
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
      </Card>
      </>)}

      {!onNews && (<>
      <div className="space-y-3">
        {tickets.map((t) => (
          <Card key={t._id} className="p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <LifeBuoy className="h-4 w-4 text-accent" />
                <span className="font-extrabold text-white">{t.subject}</span>
                <Badge tone={t.status === 'RESOLVED' ? 'green' : 'amber'}>{t.status}</Badge>
                <span className="text-zinc-400">• {t.restaurantId?.name || 'Hotel'}</span>
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => handleReplyTicket(t._id, 'IN_PROGRESS')}>
                  In Progress
                </Button>
                <Button size="sm" variant="success" onClick={() => handleReplyTicket(t._id, 'RESOLVED')}>
                  Resolve
                </Button>
              </div>
            </div>
            <p className="text-zinc-300">{t.message}</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={replyText[t._id] || ''}
                onChange={(e) => setReplyText((p) => ({ ...p, [t._id]: e.target.value }))}
                placeholder="Write a reply..."
                className="flex-1 h-9 rounded-xl bg-surface-2 border border-border-subtle px-3 text-xs text-white"
              />
              <Button size="sm" variant="primary" onClick={() => handleReplyTicket(t._id)}>
                <Send className="h-3.5 w-3.5" />
                Reply
              </Button>
            </div>
          </Card>
        ))}
      </div>
      </>)}

      {onNews && <AnnouncementList />}
    </div>
  );
}
