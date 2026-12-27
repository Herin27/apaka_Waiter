import { LeadList } from '../components/common/SuperMore';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, AlertTriangle, LifeBuoy, Activity, Plus, Mail, BellRing } from 'lucide-react';
import toast from 'react-hot-toast';
import { superApi } from '../store/useSuperAuthStore';
import { Card, Badge, Button } from '../components/ui';
import { formatCurrency } from '../utils/formatters';

export default function SuperOverviewPage() {
  const [metrics, setMetrics] = useState(null);
  const [sendingId, setSendingId] = useState(null);

  const loadOverview = useCallback(() => {
    superApi
      .get('/super/overview')
      .then((res) => setMetrics(res.data.data))
      .catch(() => toast.error('Failed to load platform overview'));
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSendTrialReminder = async (hotelId) => {
    setSendingId(hotelId);
    try {
      const res = await superApi.post(`/super/restaurants/${hotelId}/send-trial-reminder`);
      toast.success(res.data.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send reminder');
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card glow className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge tone="orange">HeryxStudio Platform Pulse</Badge>
          <h1 className="text-lg font-extrabold text-white mt-1">Super Admin Owner Dashboard</h1>
          {metrics?.ownerAlertEmail && (
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Trial &amp; Renewal Mail Alerts active for: <strong className="text-accent">{metrics.ownerAlertEmail}</strong>
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Link to="/dashboard/super/hotels/new">
            <Button size="sm" variant="primary">
              <Plus className="h-3.5 w-3.5" />
              Add New Hotel
            </Button>
          </Link>
          <Link to="/dashboard/super/hotels">
            <Button size="sm" variant="secondary">
              Manage Hotels
            </Button>
          </Link>
        </div>
      </Card>

      {/* Day 13 & Day 14 Trial Reminder Alerts on Owner Dashboard */}
      {metrics?.trialAlerts?.length > 0 && (
        <Card className="p-5 border-amber-500/45 bg-amber-500/10 space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-amber-400 animate-bounce" />
            <div>
              <h2 className="text-sm font-extrabold text-amber-200">
                14-Day Trial Reminder Alerts ({metrics.trialAlerts.length})
              </h2>
              <p className="text-zinc-300">
                These hotels are on Day 13 or Day 14 of their 14-day trial. Reminder mail sent to{' '}
                <strong>{metrics.ownerAlertEmail || 'patelherin15@gmail.com'}</strong>.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {metrics.trialAlerts.map((t) => (
              <div
                key={t.id}
                className="rounded-xl bg-surface-1/90 border border-amber-500/30 p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-white">{t.name}</span>
                    <Badge tone={t.dayNumber >= 14 ? 'red' : 'amber'}>
                      Day {t.dayNumber} of 14 ({t.daysLeft <= 0 ? 'Ends Today' : '1 Day Left'})
                    </Badge>
                    <Badge tone="orange">{t.planCode}</Badge>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Trial Ends: {new Date(t.trialEndsAt).toLocaleDateString('en-IN')} • Owner: {t.ownerEmail || '—'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={sendingId === t.id}
                    onClick={() => handleSendTrialReminder(t.id)}
                  >
                    <Mail className="h-3.5 w-3.5 text-accent" />
                    Send Mail Reminder
                  </Button>
                  <Link to={`/dashboard/super/hotels/${t.id}/inspect`}>
                    <Button size="sm" variant="primary">
                      Inspect &amp; Activate
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {metrics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <Card className="p-4 space-y-1">
            <div className="flex items-center justify-between text-zinc-400">
              <span>Total Hotels</span>
              <Building2 className="h-4 w-4 text-accent" />
            </div>
            <p className="text-2xl font-black text-white">{metrics.totalHotels}</p>
            <p className="text-[11px] text-zinc-400">
              Active: {metrics.statusCounts?.ACTIVE || 0} • Trial: {metrics.statusCounts?.TRIAL || 0} • Suspended: {metrics.statusCounts?.SUSPENDED || 0}
            </p>
          </Card>

          <Card className="p-4 space-y-1">
            <div className="flex items-center justify-between text-zinc-400">
              <span>Trials Ending (7d)</span>
              <AlertTriangle className="h-4 w-4 text-amber-400" />
            </div>
            <p className="text-2xl font-black text-amber-300">{metrics.trialsEndingThisWeek}</p>
            <p className="text-[11px] text-zinc-400">+{metrics.newSignups7d} new signups (7d)</p>
          </Card>

          <Card className="p-4 space-y-1">
            <div className="flex items-center justify-between text-zinc-400">
              <span>Churn Risk (14d idle)</span>
              <AlertTriangle className="h-4 w-4 text-red-400" />
            </div>
            <p className="text-2xl font-black text-red-400">{metrics.churnRiskHotels}</p>
            <p className="text-[11px] text-zinc-400">Overdue: {formatCurrency(metrics.overdueAmount || 0)}</p>
          </Card>

          <Card className="p-4 space-y-1">
            <div className="flex items-center justify-between text-zinc-400">
              <span>Open Tickets &amp; Sockets</span>
              <LifeBuoy className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-black text-white">{metrics.openTickets}</p>
            <p className="text-[11px] text-zinc-400 flex items-center gap-1">
              <Activity className="h-3 w-3 text-emerald-400" />
              {metrics.systemHealth?.activeSockets || 0} live sockets
            </p>
          </Card>
        </div>
      )}
      <LeadList />
    </div>
  );
}
