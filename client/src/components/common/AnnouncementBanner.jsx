import { useEffect, useState } from 'react';
import { Megaphone, X } from 'lucide-react';
import api from '../../api/axios';
import { useAuthStore } from '../../store/useAuthStore';

export default function AnnouncementBanner() {
  const user = useAuthStore((s) => s.user);
  const [announcements, setAnnouncements] = useState([]);
  const [dismissedIds, setDismissedIds] = useState([]);

  useEffect(() => {
    if (!user) return;
    api
      .get('/announcements/active')
      .then((res) => setAnnouncements(res.data.data.announcements || []))
      .catch(() => {});
  }, [user]);

  const visible = announcements.filter((a) => !dismissedIds.includes(a._id));
  if (!visible.length) return null;

  const top = visible[0];

  return (
    <div className="bg-accent/15 border-b border-accent/40 px-4 py-2 text-xs text-white flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Megaphone className="h-4 w-4 text-accent shrink-0" />
        <span>
          <strong>{top.title}:</strong> {top.message}
        </span>
      </div>
      <button
        type="button"
        onClick={() => setDismissedIds((p) => [...p, top._id])}
        className="text-zinc-300 hover:text-white cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
