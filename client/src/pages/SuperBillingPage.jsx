import { useLocation } from 'react-router-dom';
import { NewPlan } from '../components/common/SuperMore';
import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Play, FileDown, CheckCircle, Plus, Sliders, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { superApi } from '../store/useSuperAuthStore';
import { Button, Card, Badge, Input, Modal } from '../components/ui';
import { formatCurrency } from '../utils/formatters';
import { ALL_SCREENS } from '../utils/screenPermissions';

export default function SuperBillingPage() {
  const onPlans = useLocation().pathname.endsWith('plans');
  const [plans, setPlans] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [revenue, setRevenue] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [runningJob, setRunningJob] = useState(false);

  const [editingPlan, setEditingPlan] = useState(null);
  const [planScreens, setPlanScreens] = useState([]);
  const [planSetupFee, setPlanSetupFee] = useState(12000);
  const [planPriceMonthly, setPlanPriceMonthly] = useState(499);

  const [markPaidInv, setMarkPaidInv] = useState(null);
  const [payMethod, setPayMethod] = useState('UPI');
  const [payRef, setPayRef] = useState('');

  const [createInvOpen, setCreateInvOpen] = useState(false);
  const [invForm, setInvForm] = useState({ restaurantId: '', description: 'Monthly Package', amount: 999, dueInDays: 7 });

  const loadBilling = useCallback(async () => {
    try {
      const q = statusFilter ? `?status=${statusFilter}` : '';
      const [plansRes, invRes, revRes] = await Promise.all([
        superApi.get('/super/plans'),
        superApi.get(`/super/invoices${q}`),
        superApi.get('/super/revenue'),
      ]);
      setPlans(plansRes.data.data.plans || []);
      setInvoices(invRes.data.data.invoices || []);
      setRevenue(revRes.data.data);
    } catch {
      toast.error('Failed to load billing overview');
    }
  }, [statusFilter]);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const handleApplyRelevantPlans = async () => {
    try {
      const res = await superApi.post('/super/plans/seed-defaults');
      setPlans(res.data.data.plans || []);
      toast.success('Updated packages to ₹12,000 setup + ₹499 / ₹999 / ₹1,999 monthly!');
    } catch {
      toast.error('Failed to update default plans');
    }
  };

  const handleSavePlanPermissions = async (e) => {
    e.preventDefault();
    if (!editingPlan) return;
    try {
      await superApi.patch(`/super/plans/${editingPlan._id}`, {
        setupFee: Number(planSetupFee),
        priceMonthly: Number(planPriceMonthly),
        priceYearly: Number(planPriceMonthly) * 10,
        allowedScreens: planScreens,
      });
      toast.success(`Updated ${editingPlan.name} package`);
      setEditingPlan(null);
      loadBilling();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update package');
    }
  };

  const handleRunBillingJob = async () => {
    setRunningJob(true);
    try {
      const res = await superApi.post('/super/billing/run-job');
      const s = res.data.data.summary;
      toast.success(
        `Billing job ran: ${s.invoicesCreated} inv, ${s.markedOverdue} past-due, ${s.remindersSent} reminders`
      );
      loadBilling();
    } catch {
      toast.error('Failed to run billing job');
    } finally {
      setRunningJob(false);
    }
  };

  const handleMarkPaid = async (e) => {
    e.preventDefault();
    if (!markPaidInv) return;
    try {
      await superApi.post(`/super/invoices/${markPaidInv._id}/mark-paid`, {
        method: payMethod,
        reference: payRef,
      });
      toast.success(`Invoice ${markPaidInv.invoiceNo} marked PAID & hotel reactivated`);
      setMarkPaidInv(null);
      setPayRef('');
      loadBilling();
    } catch {
      toast.error('Failed to mark invoice paid');
    }
  };

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    try {
      await superApi.post('/super/invoices', invForm);
      toast.success('Invoice created');
      setCreateInvOpen(false);
      loadBilling();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create invoice');
    }
  };

  const handleDownloadPdf = async (inv) => {
    try {
      const res = await superApi.get(`/super/invoices/${inv._id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoiceNo}.pdf`;
      a.click();
    } catch {
      toast.error('Failed to download PDF invoice');
    }
  };

  return (
    <div className="space-y-6">
      <Card glow className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CreditCard className="h-5 w-5 text-accent" />
          <div>
            <h1 className="text-lg font-extrabold text-white">{onPlans ? 'Plans and screen permissions' : 'Subscriptions and invoices'}</h1>
            <p className="text-xs text-zinc-400">
              One-time ₹12,000 setup + affordable monthly packages (₹499 / ₹999 / ₹1,999), invoices &amp; reminders
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={handleApplyRelevantPlans}>
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            Sync ₹12k + ₹499/₹999/₹1,999 Plans
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setCreateInvOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Create Invoice
          </Button>
          <Button size="sm" variant="primary" loading={runningJob} onClick={handleRunBillingJob}>
            <Play className="h-3.5 w-3.5" />
            Run Billing &amp; Trial Check
          </Button>
        </div>
      </Card>

      {!onPlans && (<>
      {revenue && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-4">
            <p className="text-xs text-zinc-400">Monthly Recurring (MRR)</p>
            <p className="mt-1 text-2xl font-black text-white">{formatCurrency(revenue.mrr)}</p>
            <p className="text-[11px] text-zinc-400">ARR: {formatCurrency(revenue.arr)}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-zinc-400">Collected This Month</p>
            <p className="mt-1 text-2xl font-black text-emerald-400">
              {formatCurrency(revenue.collectedThisMonth)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-zinc-400">Overdue Amount</p>
            <p className="mt-1 text-2xl font-black text-red-400">
              {formatCurrency(revenue.overdueAmount)}
            </p>
            <p className="text-[11px] text-zinc-400">{revenue.overdueCount} overdue invoice(s)</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs text-zinc-400">Churn / Trials</p>
            <p className="mt-1 text-2xl font-black text-white">{revenue.churnRate}%</p>
            <p className="text-[11px] text-amber-300">{revenue.trialCount} on 14-day trial</p>
          </Card>
        </div>
      )}
      </>)}

      {onPlans && (<>
      {/* Packages & Screen Permissions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((p) => (
          <Card key={p._id} className="p-5 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-white text-sm">{p.name}</span>
                <Badge tone="orange">{p.code}</Badge>
              </div>
              <div>
                <p className="text-2xl font-black text-accent">
                  {formatCurrency(p.priceMonthly)} <span className="text-xs text-zinc-400">/ month</span>
                </p>
                <p className="text-[11px] font-bold text-emerald-400">
                  + {formatCurrency(p.setupFee ?? 12000)} one-time setup
                </p>
              </div>
              {p.description && <p className="text-[11px] text-zinc-400">{p.description}</p>}
              <p className="text-[11px] text-zinc-300">
                {p.limits?.maxBranches} branch(es) • {p.limits?.maxTables} tables • {(p.allowedScreens || []).length} screens
              </p>
              <div className="flex flex-wrap gap-1 pt-1">
                {(p.allowedScreens || []).map((sc) => (
                  <span key={sc} className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
                    {sc}
                  </span>
                ))}
              </div>
            </div>
            <div className="pt-2">
              <Button
                size="sm"
                variant="secondary"
                className="w-full"
                onClick={() => {
                  setEditingPlan(p);
                  setPlanSetupFee(p.setupFee ?? 12000);
                  setPlanPriceMonthly(p.priceMonthly);
                  setPlanScreens(Array.isArray(p.allowedScreens) ? [...p.allowedScreens] : ALL_SCREENS.map((s) => s.key));
                }}
              >
                <Sliders className="h-3.5 w-3.5" />
                Edit Price &amp; Screens
              </Button>
            </div>
          </Card>
        ))}
      </div>
      </>)}

      {!onPlans && (<>
      {/* Invoices List */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-white">Platform Invoices</h2>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-xl bg-surface-2 border border-border-subtle px-3 text-xs font-bold text-white"
          >
            <option value="">All Invoices</option>
            <option value="SENT">SENT</option>
            <option value="OVERDUE">OVERDUE</option>
            <option value="PAID">PAID</option>
            <option value="VOID">VOID</option>
          </select>
        </div>

        <div className="space-y-2.5">
          {invoices.length === 0 ? (
            <p className="text-xs text-zinc-400">No invoices generated yet.</p>
          ) : (
            invoices.map((inv) => (
              <div
                key={inv._id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-white">{inv.invoiceNo}</span>
                    <Badge tone={inv.status === 'PAID' ? 'green' : inv.status === 'OVERDUE' ? 'red' : 'amber'}>
                      {inv.status}
                    </Badge>
                    <span className="font-bold text-zinc-300">{inv.restaurantId?.name || 'Hotel'}</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Total: <strong className="text-white">{formatCurrency(inv.total)}</strong> • Due:{' '}
                    {new Date(inv.dueDate).toLocaleDateString('en-IN')}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => handleDownloadPdf(inv)}>
                    <FileDown className="h-3.5 w-3.5" />
                    PDF
                  </Button>
                  {inv.status !== 'PAID' && inv.status !== 'VOID' && (
                    <Button
                      size="sm"
                      variant="success"
                      onClick={() => {
                        setMarkPaidInv(inv);
                        setPayRef('');
                      }}
                    >
                      <CheckCircle className="h-3.5 w-3.5" />
                      Mark Paid
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
      </>)}

      {/* Edit Package Modal */}
      <Modal
        open={Boolean(editingPlan)}
        onClose={() => setEditingPlan(null)}
        title={`Configure ${editingPlan?.name || ''} Package`}
      >
        <form onSubmit={handleSavePlanPermissions} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="One-Time Setup Fee (INR)"
              type="number"
              value={planSetupFee}
              onChange={(e) => setPlanSetupFee(e.target.value)}
            />
            <Input
              label="Monthly Price (INR)"
              type="number"
              value={planPriceMonthly}
              onChange={(e) => setPlanPriceMonthly(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-2 p-3">
            {ALL_SCREENS.map((sc) => (
              <label key={sc.key} className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={planScreens.includes(sc.key)}
                  onChange={() =>
                    setPlanScreens((prev) =>
                      prev.includes(sc.key) ? prev.filter((x) => x !== sc.key) : [...prev, sc.key]
                    )
                  }
                  className="accent-[#E8591A]"
                />
                <span>{sc.label}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditingPlan(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Package
            </Button>
          </div>
        </form>
      </Modal>

      {/* Mark Paid Modal */}
      <Modal
        open={Boolean(markPaidInv)}
        onClose={() => setMarkPaidInv(null)}
        title={`Mark Invoice ${markPaidInv?.invoiceNo || ''} Paid`}
      >
        <form onSubmit={handleMarkPaid} className="space-y-3.5">
          <label className="block text-xs font-bold text-zinc-300">Payment Method</label>
          <select
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value)}
            className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 text-xs font-bold text-white"
          >
            <option value="UPI">UPI</option>
            <option value="BANK">Bank Transfer / NEFT</option>
            <option value="CASH">Cash</option>
            <option value="CHEQUE">Cheque</option>
          </select>
          <Input
            label="UTR / Transaction Reference"
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setMarkPaidInv(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Confirm Payment
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Manual Invoice Modal */}
      <Modal
        open={createInvOpen}
        onClose={() => setCreateInvOpen(false)}
        title="Create Manual Platform Invoice"
      >
        <form onSubmit={handleCreateInvoice} className="space-y-3.5">
          <Input
            label="Restaurant ID *"
            required
            value={invForm.restaurantId}
            onChange={(e) => setInvForm((p) => ({ ...p, restaurantId: e.target.value }))}
          />
          <Input
            label="Description"
            value={invForm.description}
            onChange={(e) => setInvForm((p) => ({ ...p, description: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Base Amount (INR) *"
              type="number"
              required
              value={invForm.amount}
              onChange={(e) => setInvForm((p) => ({ ...p, amount: e.target.value }))}
            />
            <Input
              label="Due In Days"
              type="number"
              value={invForm.dueInDays}
              onChange={(e) => setInvForm((p) => ({ ...p, dueInDays: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateInvOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Issue Invoice
            </Button>
          </div>
        </form>
      </Modal>
      {onPlans && <NewPlan />}
    </div>
  );
}
