import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { PauseCircle, CreditCard, Phone, Mail, MessageSquare, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Card, Badge, Input } from '../components/ui';
import { useAuthStore } from '../store/useAuthStore';
import { formatCurrency } from '../utils/formatters';

export default function SuspendedPage() {
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const isLimitedStaff = ['waiter', 'kitchen'].includes(user?.role);

  const meta = location.state?.tenantMeta || {};
  const support = location.state?.supportContact || {
    company: 'HeryxStudio',
    email: 'support@heryxstudio.in',
    phone: '+91-98250-00000',
    whatsapp: 'https://wa.me/919825000000',
  };

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSupportSubmit = (e) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    setSent(true);
    toast.success('Support request logged for HeryxStudio team.');
  };

  if (isLimitedStaff) {
    return (
      <div className="min-h-screen bg-bg-primary text-white flex items-center justify-center p-6">
        <Card glow className="max-w-md w-full p-7 text-center space-y-4">
          <PauseCircle className="h-12 w-12 text-amber-400 mx-auto" />
          <h1 className="text-xl font-extrabold text-white">Service Paused</h1>
          <p className="text-sm text-zinc-300">Please contact your manager.</p>
          <p className="text-[11px] text-zinc-500 pt-2">Designed &amp; Developed by HeryxStudio</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-dotted-grid text-white flex items-center justify-center p-6">
      <Card glow className="max-w-xl w-full p-7 space-y-6">
        <div className="space-y-2">
          <Badge tone="red">
            <PauseCircle className="h-3.5 w-3.5" />
            Subscription Paused
          </Badge>
          <h1 className="text-2xl font-extrabold text-white">
            Your HeryxStudio subscription is paused.
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            {meta.restaurantName ? `${meta.restaurantName} • ` : ''}
            Reason: <strong className="text-amber-300">{meta.suspendedReason || 'Payment pending'}</strong>
            {typeof meta.amountDue === 'number' ? ` • Amount Due: ${formatCurrency(meta.amountDue)}` : ''}
            {meta.currentPeriodEnd
              ? ` • Due Date: ${new Date(meta.currentPeriodEnd).toLocaleDateString()}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button
            variant="primary"
            size="md"
            onClick={() => toast('Complete payment in Admin Billing or via Razorpay checkout.')}
          >
            <CreditCard className="h-4 w-4" />
            Pay Now
          </Button>
          <a
            href={support.whatsapp}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-4 py-2 text-xs font-bold text-emerald-300"
          >
            <MessageSquare className="h-4 w-4" />
            WhatsApp
          </a>
          <a
            href={`mailto:${support.email}`}
            className="inline-flex items-center gap-2 rounded-xl bg-surface-2 border border-border-subtle px-4 py-2 text-xs font-bold text-zinc-200"
          >
            <Mail className="h-4 w-4" />
            {support.email}
          </a>
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-surface-2 border border-border-subtle px-3 py-2 text-xs text-zinc-300">
            <Phone className="h-3.5 w-3.5 text-accent" />
            {support.phone}
          </span>
        </div>

        <form onSubmit={handleSupportSubmit} className="space-y-3 pt-2 border-t border-border-subtle">
          <p className="text-xs font-bold text-white">Contact HeryxStudio Support</p>
          <Input
            label="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Payment confirmation / Reactivation request"
          />
          <textarea
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share your payment reference or question..."
            className="w-full rounded-xl bg-surface-2 border border-border-subtle p-3 text-xs text-white"
          />
          <Button type="submit" variant="secondary" size="sm">
            <Send className="h-3.5 w-3.5 text-accent" />
            {sent ? 'Ticket Sent' : 'Send Support Message'}
          </Button>
        </form>

        <p className="text-[11px] text-zinc-500 text-center">
          Designed &amp; Developed by HeryxStudio
        </p>
      </Card>
    </div>
  );
}
