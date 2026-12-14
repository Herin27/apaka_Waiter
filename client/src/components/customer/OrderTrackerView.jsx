import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChefHat,
  BellRing,
  Utensils,
  Clock,
  XCircle,
  PlusCircle,
  Receipt,
  Sparkles,
  Gamepad2,
  Star,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import { Card, Button, StatusPill, Badge } from '../ui';
import { formatCurrency } from '../../utils/formatters';
import { cn } from '../../utils/cn';
import MindFreshGamesModal from './MindFreshGamesModal';

const STEPS = [
  { key: 'PLACED', label: 'Received', icon: BellRing },
  { key: 'CONFIRMED', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'PREPARING', label: 'Preparing', icon: ChefHat },
  { key: 'READY', label: 'Ready', icon: Sparkles },
  { key: 'SERVED', label: 'Served', icon: Utensils },
];

const STEP_INDEX = {
  PLACED: 0,
  CONFIRMED: 1,
  PREPARING: 2,
  READY: 3,
  SERVED: 4,
  PAID: 4,
};

const ISSUE_OPTIONS = [
  { value: 'NONE', label: 'No Issue — Great Experience' },
  { value: 'FOOD_QUALITY', label: 'Food Quality / Freshness Problem' },
  { value: 'TASTE_SPICE', label: 'Taste / Spice / Sweetness Issue' },
  { value: 'SERVICE_SPEED', label: 'Delayed / Slow Service' },
  { value: 'BILLING', label: 'Bill / Pricing / Payment Issue' },
  { value: 'OTHER', label: 'Other Problem' },
];

function EtaCountdown({ createdAt, etaMinutes = 18, status }) {
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    const targetMs = new Date(createdAt).getTime() + etaMinutes * 60 * 1000;
    const tick = () => {
      setRemainingSec(Math.max(0, Math.floor((targetMs - Date.now()) / 1000)));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [createdAt, etaMinutes]);

  if (['READY', 'SERVED', 'PAID'].includes(status)) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-3 py-1 text-xs font-bold text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" />
        {status === 'READY' ? 'Ready to serve!' : 'Order completed & served'}
      </span>
    );
  }

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  return (
    <span className="inline-flex items-center gap-1.5 rounded-xl bg-accent/15 border border-accent/40 px-3 py-1 font-mono text-xs font-bold text-accent">
      <Clock className="h-3.5 w-3.5" />
      ETA {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
    </span>
  );
}

export default function OrderTrackerView({
  orders = [],
  currency = 'INR',
  onAddMoreItems,
  onRequestBill,
  billCooldown = 0,
}) {
  const [gamesOpen, setGamesOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [issueCategory, setIssueCategory] = useState('NONE');
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const activeOrder = orders[0] || null;

  if (!activeOrder) {
    return (
      <Card className="p-6 text-center space-y-4">
        <p className="text-sm text-zinc-400">No orders placed in this session yet.</p>
        <Button onClick={onAddMoreItems}>Explore Menu</Button>
      </Card>
    );
  }

  const isFailed = ['REJECTED', 'CANCELLED'].includes(activeOrder.status);
  const isCompleted = ['SERVED', 'PAID'].includes(activeOrder.status);
  const isWaiting = ['PLACED', 'CONFIRMED', 'PREPARING'].includes(activeOrder.status);
  const currentStep = STEP_INDEX[activeOrder.status] ?? 0;

  const handleQuickOrderReview = async (e) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      await api.post('/public/feedback', {
        rating,
        foodRating: rating,
        serviceRating: rating,
        issueCategory,
        orderCompleted: true,
        comment: comment.trim(),
      });
      setReviewSubmitted(true);
      toast.success('Thank you! Your review & issue feedback reached the hotel owner.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <Card glow className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              Order #{activeOrder.orderNo}
            </span>
            <h2 className="text-lg font-extrabold text-white mt-0.5">Live Kitchen Status</h2>
          </div>
          <EtaCountdown
            createdAt={activeOrder.createdAt}
            etaMinutes={activeOrder.estimatedPrepMinutes || 18}
            status={activeOrder.status}
          />
        </div>

        {isWaiting && (
          <div className="rounded-2xl bg-accent/10 border border-accent/35 p-3.5 flex items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-bold text-white">Feeling bored while waiting?</p>
              <p className="text-[11px] text-zinc-300">Play a quick mind-fresh game while your food is being prepared.</p>
            </div>
            <Button size="sm" variant="primary" onClick={() => setGamesOpen(true)}>
              <Gamepad2 className="h-3.5 w-3.5" />
              Play Game
            </Button>
          </div>
        )}

        {isFailed ? (
          <div className="rounded-2xl bg-red-500/15 border border-red-500/40 p-4 flex items-start gap-3">
            <XCircle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-red-300">
                Order {activeOrder.status === 'REJECTED' ? 'Declined' : 'Cancelled'}
              </p>
              <p className="text-xs text-red-200/80 mt-0.5">
                {activeOrder.rejectReason || 'Please ask your server for assistance.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="relative flex items-center justify-between pt-2">
            <div className="absolute left-4 right-4 top-6 h-0.5 bg-surface-3 -z-0" />
            {STEPS.map((step, idx) => {
              const Icon = step.icon;
              const done = idx <= currentStep;
              const active = idx === currentStep;
              return (
                <div key={step.key} className="relative z-10 flex flex-col items-center gap-1.5">
                  <div
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full border transition',
                      active
                        ? 'bg-accent text-white border-accent shadow-orange-glow scale-110'
                        : done
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-surface-2 text-zinc-500 border-border-subtle'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <span
                    className={cn(
                      'text-[10px] font-bold',
                      active ? 'text-accent' : done ? 'text-zinc-200' : 'text-zinc-500'
                    )}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {isCompleted && (
        <Card className="p-5 space-y-3.5 border-accent/40 text-xs">
          <div>
            <Badge tone="green">Order Completed</Badge>
            <h3 className="text-base font-extrabold text-white mt-1">
              How was your completed order?
            </h3>
            <p className="text-zinc-400">
              Share your review or report any problem/issue so the hotel owner knows what needs attention.
            </p>
          </div>

          {reviewSubmitted ? (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 p-3 text-emerald-300 font-bold">
              Review &amp; issue report submitted to hotel management!
            </div>
          ) : (
            <form onSubmit={handleQuickOrderReview} className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-zinc-300">Rating:</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={cn(
                          'h-5 w-5',
                          star <= rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-600'
                        )}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-zinc-300 mb-1">
                  Any Problem or Issue? (Helps Owner Identify Root Cause)
                </label>
                <select
                  value={issueCategory}
                  onChange={(e) => setIssueCategory(e.target.value)}
                  className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 text-white font-bold"
                >
                  {ISSUE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Describe what went great or what exact issue happened..."
                className="w-full rounded-xl bg-surface-2 border border-border-subtle p-3 text-white placeholder:text-zinc-500"
              />

              <Button type="submit" variant="primary" loading={submittingReview} className="w-full">
                Submit Order Review &amp; Issue Feedback
              </Button>
            </form>
          )}
        </Card>
      )}

      <Card className="p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-white">Items in This Order</h3>
          <StatusPill status={activeOrder.status} />
        </div>
        <div className="space-y-2">
          {(activeOrder.items || []).map((item, idx) => (
            <div key={item._id || idx} className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
              <div>
                <span className="font-bold text-white">{item.qty}× {item.name}</span>
                {item.variant?.name && <span className="text-zinc-400"> ({item.variant.name})</span>}
              </div>
              <strong className="text-white">{formatCurrency(Number(item.price || 0) * Number(item.qty || 1), currency)}</strong>
            </div>
          ))}
        </div>
        <div className="flex justify-between pt-2 border-t border-border-subtle text-sm font-extrabold text-white">
          <span>Order Total</span>
          <span className="text-accent">{formatCurrency(activeOrder.total, currency)}</span>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={onAddMoreItems}>
          <PlusCircle className="h-4 w-4" />
          Add More Items
        </Button>
        <Button variant="primary" disabled={billCooldown > 0} onClick={onRequestBill}>
          <Receipt className="h-4 w-4" />
          {billCooldown > 0 ? `Bill Requested (${billCooldown}s)` : 'Call Waiter for Bill'}
        </Button>
      </div>

      <MindFreshGamesModal open={gamesOpen} onClose={() => setGamesOpen(false)} />
    </div>
  );
}
