import CashShift from '../components/cashier/CashShift';
import { useCallback, useEffect, useState } from 'react';
import {
  Receipt,
  Printer,
  Download,
  Tag,
  Plus,
  Trash2,
  RotateCcw,
  FileSpreadsheet,
  CheckCircle2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { useSocket } from '../api/socket';
import { useAuthStore } from '../store/useAuthStore';
import {
  Button,
  Card,
  Badge,
  StatusPill,
  Input,
  Modal,
  EmptyState,
  Skeleton,
} from '../components/ui';
import { formatCurrency } from '../utils/formatters';
import { cn } from '../utils/cn';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

export default function CashierDashboardPage() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = ['admin', 'superadmin'].includes(user?.role);

  const [activeTab, setActiveTab] = useState('pos');
  const [loading, setLoading] = useState(true);
  const [openTables, setOpenTables] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [activeBill, setActiveBill] = useState(null);

  const [couponInput, setCouponInput] = useState('');
  const [tipInput, setTipInput] = useState('0');
  const [splitMode, setSplitMode] = useState('FULL');
  const [equalWays, setEqualWays] = useState(2);
  const [selectedItemIds, setSelectedItemIds] = useState([]);

  const [paymentRows, setPaymentRows] = useState([
    { method: 'UPI', amount: '', transactionRef: '' },
  ]);
  const [settling, setSettling] = useState(false);

  const [recentPayments, setRecentPayments] = useState([]);
  const [refundTarget, setRefundTarget] = useState(null);
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);

  const [zDate, setZDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }));
  const [zReport, setZReport] = useState(null);
  const [billRequestedSessionIds, setBillRequestedSessionIds] = useState([]);

  const normalizeEntry = (raw) => {
    const bill = raw.bill || {
      sessionId: raw.sessionId || raw.session?._id,
      table: raw.table,
      items: [],
      ordersCount: raw.ordersCount || 0,
      subtotal: raw.subtotal || 0,
      tax: raw.tax || 0,
      serviceCharge: raw.serviceCharge || 0,
      discount: raw.discount || 0,
      tip: raw.tip || 0,
      grandTotal: raw.grandTotal || 0,
      paidAmount: raw.paidAmount || 0,
      balanceDue: raw.balanceDue || 0,
      isFullyPaid: false,
    };
    return {
      sessionId: raw.sessionId || raw.session?._id,
      table: raw.table || bill.table,
      ordersCount: raw.ordersCount ?? bill.ordersCount ?? 0,
      balanceDue: bill.balanceDue ?? raw.balanceDue ?? 0,
      grandTotal: bill.grandTotal ?? raw.grandTotal ?? 0,
      bill,
    };
  };

  const fetchOpenTables = useCallback(async () => {
    try {
      const res = await api.get('/payments/open-tables');
      const rawList = res.data?.data?.openTables || res.data?.data?.tables || [];
      const list = rawList.map(normalizeEntry).filter((x) => x.sessionId);
      setOpenTables(list);

      const needsBillIds = list
        .filter((x) => x.table?.status === 'NEEDS_BILL')
        .map((x) => String(x.sessionId));
      if (needsBillIds.length > 0) {
        setBillRequestedSessionIds((prev) => Array.from(new Set([...prev, ...needsBillIds])));
      }

      if (list.length > 0) {
        const current =
          list.find((t) => String(t.sessionId) === String(selectedSessionId)) || list[0];
        setSelectedSessionId(current.sessionId);
        setActiveBill(current.bill);
        setTipInput(String(current.bill?.tip || 0));
        setPaymentRows([
          { method: 'UPI', amount: String(current.bill?.balanceDue ?? 0), transactionRef: '' },
        ]);
      } else {
        setSelectedSessionId(null);
        setActiveBill(null);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load open tables');
    } finally {
      setLoading(false);
    }
  }, [selectedSessionId]);

  const fetchRecentPayments = useCallback(async () => {
    try {
      const res = await api.get('/payments');
      setRecentPayments(res.data?.data?.payments || []);
    } catch {}
  }, []);

  const fetchZReport = useCallback(async (dateVal) => {
    try {
      const res = await api.get(`/reports/z-report?date=${dateVal}`);
      setZReport(res.data?.data || null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load Z-Report');
    }
  }, []);

  useEffect(() => {
    fetchOpenTables();
    fetchRecentPayments();
  }, [fetchOpenTables, fetchRecentPayments]);

  useEffect(() => {
    if (activeTab === 'zreport') {
      fetchZReport(zDate);
    }
  }, [activeTab, zDate, fetchZReport]);

  useSocket('order:new', () => fetchOpenTables());
  useSocket('order:updated', () => fetchOpenTables());
  useSocket('table:updated', () => fetchOpenTables());
  useSocket('bill:paid', () => {
    fetchOpenTables();
    fetchRecentPayments();
  });

  useSocket('call:new', (payload) => {
    const call = payload?.call;
    if (call?.type === 'BILL') {
      const sid = call.sessionId?._id || call.sessionId;
      if (sid) {
        setBillRequestedSessionIds((prev) => (prev.includes(String(sid)) ? prev : [...prev, String(sid)]));
      }
      toast(`Bill requested from Table ${call.tableId?.name || ''}!`, { icon: '🧾' });
      fetchOpenTables();
    }
  });

  useSocket('table:updated', (payload) => {
    const tbl = payload?.table;
    if (tbl?.status === 'NEEDS_BILL' && tbl?.currentSessionId) {
      setBillRequestedSessionIds((prev) =>
        prev.includes(String(tbl.currentSessionId)) ? prev : [...prev, String(tbl.currentSessionId)]
      );
    }
    fetchOpenTables();
  });

  const handleSelectTable = (entry) => {
    setSelectedSessionId(entry.sessionId);
    setActiveBill(entry.bill);
    setTipInput(String(entry.bill?.tip || 0));
    setSelectedItemIds([]);
    setSplitMode('FULL');
    setPaymentRows([
      { method: 'UPI', amount: String(entry.bill?.balanceDue ?? 0), transactionRef: '' },
    ]);
  };

  const handleApplyCoupon = async (e) => {
    e.preventDefault();
    if (!selectedSessionId || !couponInput.trim()) return;
    try {
      const res = await api.post('/bill/apply-coupon', {
        sessionId: selectedSessionId,
        code: couponInput.trim(),
      });
      const updated = res.data.data.bill;
      setActiveBill(updated);
      setPaymentRows([{ method: 'UPI', amount: String(updated.balanceDue), transactionRef: '' }]);
      setCouponInput('');
      toast.success(res.data.data.message);
      fetchOpenTables();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Coupon could not be applied');
    }
  };

  const handleUpdateTip = async () => {
    if (!selectedSessionId) return;
    try {
      const res = await api.patch(`/sessions/${selectedSessionId}/tip`, {
        tipAmount: Number(tipInput || 0),
      });
      const updated = res.data.data.bill;
      setActiveBill(updated);
      setPaymentRows([{ method: 'UPI', amount: String(updated.balanceDue), transactionRef: '' }]);
      toast.success('Tip updated');
      fetchOpenTables();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update tip');
    }
  };

  const applySplitAmountToPaymentRow = (amount) => {
    setPaymentRows([{ method: 'UPI', amount: String(Math.round(amount * 100) / 100), transactionRef: '' }]);
  };

  const handleAddMixedRow = () => {
    const allocated = paymentRows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const remaining = Math.max(0, (activeBill?.balanceDue || 0) - allocated);
    setPaymentRows((prev) => [
      ...prev,
      { method: 'CASH', amount: String(remaining), transactionRef: '' },
    ]);
  };

  const handleRecordPayment = async () => {
    if (!selectedSessionId || settling) return;
    const validRows = paymentRows.filter((r) => Number(r.amount) > 0);
    if (!validRows.length) {
      toast.error('Enter a valid payment amount');
      return;
    }

    setSettling(true);
    try {
      const res = await api.post('/payments/record', {
        sessionId: selectedSessionId,
        closeSession: true,
        payments: validRows.map((r) => ({
          method: r.method,
          amount: Number(r.amount),
          transactionRef: r.transactionRef,
        })),
        splitMeta: { mode: splitMode },
      });

      const { settled, bill } = res.data.data;
      toast.success(
        settled
          ? `Bill settled! Invoice ${bill.invoiceNo || ''} ready.`
          : `Partial payment recorded. Remaining due: ₹${bill.balanceDue}`
      );
      await fetchOpenTables();
      await fetchRecentPayments();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSettling(false);
    }
  };

  const handleConfirmRefund = async (e) => {
    e.preventDefault();
    if (!refundTarget || refundReason.trim().length < 2) return;
    setRefunding(true);
    try {
      await api.post(`/payments/${refundTarget._id}/refund`, {
        reason: refundReason.trim(),
        action: 'REFUNDED',
      });
      toast.success('Payment refunded & logged');
      setRefundTarget(null);
      setRefundReason('');
      fetchRecentPayments();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Refund failed (Admin approval required)');
    } finally {
      setRefunding(false);
    }
  };

  const downloadInvoicePdf = async (sessionId, invoiceNo) => {
    try {
      const res = await api.get(`/sessions/${sessionId}/invoice.pdf`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${invoiceNo || 'invoice'}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      toast.error('Could not download PDF invoice');
    }
  };

  const openThermalBill = (sessionId) => {
    const token = localStorage.getItem('aw_token') || '';
    window.open(
      `${API_BASE}/sessions/${sessionId}/thermal-bill${token ? `?token=${encodeURIComponent(token)}` : ''}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const selectedItemsTotal = (activeBill?.items || [])
    .filter((it, idx) => selectedItemIds.includes(String(it._id || idx)))
    .reduce((sum, it) => sum + Number(it.lineTotal || 0), 0);

  return (
    <div className="space-y-5">
      <CashShift />
      <Card glow className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent border border-accent/35">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-white">Cashier POS &amp; Billing</h1>
            <p className="text-xs text-zinc-400">
              Settle table bills, split checks, apply coupons, print receipts &amp; view Z-Reports
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl bg-surface-2 p-1">
          {[
            { id: 'pos', label: 'POS Billing' },
            { id: 'payments', label: 'Payments & Refunds' },
            { id: 'zreport', label: 'Daily Z-Report' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer',
                activeTab === t.id
                  ? 'bg-accent text-white shadow-orange-sm'
                  : 'text-zinc-400 hover:text-white'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Card>

      {activeTab === 'pos' && (
        loading ? (
          <Skeleton className="h-72 w-full" />
        ) : openTables.length === 0 ? (
          <EmptyState
            title="No Open Table Sessions"
            description="When customers scan a QR code or place an order, active table bills appear here for settlement."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-400 px-1">
                Open Tables ({openTables.length})
              </p>
              {openTables.map((entry) => {
                const active = String(entry.sessionId) === String(selectedSessionId);
                return (
                  <button
                    key={entry.sessionId}
                    type="button"
                    onClick={() => handleSelectTable(entry)}
                    className={cn(
                      'w-full text-left rounded-2xl border p-4 transition cursor-pointer',
                      active
                        ? 'bg-accent/15 border-accent text-white'
                        : 'bg-surface-1 border-border-subtle text-zinc-300 hover:bg-surface-2'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-white">
                          Table {entry.table?.name || 'T1'}
                        </span>
                        {(billRequestedSessionIds.includes(String(entry.sessionId)) ||
                          entry.table?.status === 'NEEDS_BILL') && (
                          <Badge tone="amber">Bill Requested</Badge>
                        )}
                      </div>
                      <StatusPill status={entry.table?.status || 'SEATED'} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs">
                      <span className="text-zinc-400">{entry.ordersCount} order(s)</span>
                      <strong className="text-accent">
                        Due: {formatCurrency(entry.balanceDue)}
                      </strong>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-8 space-y-4">
              {activeBill && (
                <Card className="p-5 space-y-5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                    <div>
                      <h2 className="text-base font-extrabold text-white">
                        Table {activeBill.table?.name || 'T1'} Bill
                      </h2>
                      <p className="text-zinc-400">{activeBill.ordersCount} active order(s)</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => openThermalBill(activeBill.sessionId)}>
                        <Printer className="h-3.5 w-3.5" />
                        Print Receipt
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => downloadInvoicePdf(activeBill.sessionId, activeBill.invoiceNo)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-52 overflow-y-auto">
                    {(activeBill.items || []).map((it, idx) => {
                      const rowId = String(it._id || idx);
                      return (
                        <div key={rowId} className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
                          <div className="flex items-center gap-2">
                            {splitMode === 'BY_ITEM' && (
                              <input
                                type="checkbox"
                                checked={selectedItemIds.includes(rowId)}
                                onChange={() =>
                                  setSelectedItemIds((prev) =>
                                    prev.includes(rowId) ? prev.filter((x) => x !== rowId) : [...prev, rowId]
                                  )
                                }
                                className="accent-[#E8591A]"
                              />
                            )}
                            <span className="text-white font-semibold">
                              {it.qty}× {it.name}
                            </span>
                            {it.orderNo && <span className="text-zinc-500 font-mono">#{it.orderNo}</span>}
                          </div>
                          <strong className="text-white">{formatCurrency(it.lineTotal)}</strong>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border-subtle">
                    <form onSubmit={handleApplyCoupon} className="flex gap-2">
                      <Input
                        placeholder="Coupon code"
                        icon={Tag}
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                      />
                      <Button type="submit" size="sm" variant="secondary">
                        Apply
                      </Button>
                    </form>
                    <div className="space-y-1.5">
                      <div className="flex gap-2 items-end">
                        <Input
                          label="Tip (₹)"
                          type="number"
                          value={tipInput}
                          onChange={(e) => setTipInput(e.target.value)}
                        />
                        <Button type="button" size="sm" variant="secondary" onClick={handleUpdateTip}>
                          Save Tip
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[0, 30, 50, 100].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setTipInput(String(preset))}
                            className="rounded-lg bg-surface-2 hover:bg-surface-3 border border-border-subtle px-2 py-1 text-[11px] font-bold text-zinc-300 cursor-pointer"
                          >
                            {preset === 0 ? '₹0' : `+₹${preset}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-border-subtle">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-zinc-300">Split Mode:</span>
                      {['FULL', 'EQUAL', 'BY_ITEM'].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setSplitMode(m);
                            if (m === 'FULL') applySplitAmountToPaymentRow(activeBill.balanceDue);
                            if (m === 'EQUAL') applySplitAmountToPaymentRow((activeBill.balanceDue || 0) / Math.max(2, equalWays));
                          }}
                          className={cn(
                            'rounded-lg px-2.5 py-1 font-bold cursor-pointer',
                            splitMode === m ? 'bg-accent text-white' : 'bg-surface-2 text-zinc-400'
                          )}
                        >
                          {m}
                        </button>
                      ))}
                      {splitMode === 'EQUAL' && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={2}
                            max={20}
                            value={equalWays}
                            onChange={(e) => {
                              const ways = Math.max(2, Number(e.target.value || 2));
                              setEqualWays(ways);
                              applySplitAmountToPaymentRow((activeBill.balanceDue || 0) / ways);
                            }}
                            className="w-16 h-8 rounded-lg bg-surface-2 border border-border-subtle px-2 text-white font-bold"
                          />
                          <span className="text-zinc-400">ways</span>
                        </div>
                      )}
                      {splitMode === 'BY_ITEM' && (
                        <Button type="button" size="sm" variant="secondary" onClick={() => applySplitAmountToPaymentRow(selectedItemsTotal)}>
                          Use Selected ({formatCurrency(selectedItemsTotal)})
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-surface-2 p-4 space-y-1.5">
                    <div className="flex justify-between text-zinc-400">
                      <span>Subtotal</span>
                      <span>{formatCurrency(activeBill.subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-400">
                      <span>Tax</span>
                      <span>{formatCurrency(activeBill.tax)}</span>
                    </div>
                    {Number(activeBill.discount || 0) > 0 && (
                      <div className="flex justify-between text-emerald-400">
                        <span>Discount</span>
                        <span>-{formatCurrency(activeBill.discount)}</span>
                      </div>
                    )}
                    {Number(activeBill.tip || 0) > 0 && (
                      <div className="flex justify-between text-amber-300">
                        <span>Tip</span>
                        <span>+{formatCurrency(activeBill.tip)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-extrabold text-white pt-2 border-t border-border-subtle">
                      <span>Balance Due</span>
                      <span className="text-accent">{formatCurrency(activeBill.balanceDue)}</span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">Record Payment</span>
                      <Button type="button" size="sm" variant="secondary" onClick={handleAddMixedRow}>
                        <Plus className="h-3.5 w-3.5" />
                        Split Tender
                      </Button>
                    </div>
                    {paymentRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <select
                          value={row.method}
                          onChange={(e) =>
                            setPaymentRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, method: e.target.value } : r))
                            )
                          }
                          className="sm:col-span-3 h-10 rounded-xl bg-surface-2 border border-border-subtle px-2.5 font-bold text-white"
                        >
                          <option value="UPI">UPI</option>
                          <option value="CASH">CASH</option>
                          <option value="CARD">CARD</option>
                        </select>
                        <input
                          type="number"
                          placeholder="Amount"
                          value={row.amount}
                          onChange={(e) =>
                            setPaymentRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r))
                            )
                          }
                          className="sm:col-span-4 h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 text-white font-bold"
                        />
                        <input
                          type="text"
                          placeholder="Txn / UTR ref (optional)"
                          value={row.transactionRef}
                          onChange={(e) =>
                            setPaymentRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, transactionRef: e.target.value } : r))
                            )
                          }
                          className="sm:col-span-4 h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 text-white"
                        />
                        {paymentRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setPaymentRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="sm:col-span-1 h-10 flex items-center justify-center text-red-400 hover:bg-red-500/10 rounded-xl cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    loading={settling}
                    onClick={handleRecordPayment}
                    className="w-full"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Settle Bill &amp; Close Table
                  </Button>
                </Card>
              )}
            </div>
          </div>
        )
      )}

      {activeTab === 'payments' && (
        <Card className="p-5 space-y-3 text-xs">
          <h2 className="text-sm font-extrabold text-white">Recent Payments ({recentPayments.length})</h2>
          {recentPayments.length === 0 ? (
            <p className="text-zinc-400">No payments recorded yet.</p>
          ) : (
            recentPayments.map((p) => (
              <div key={p._id} className="rounded-xl bg-surface-2 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-white">{p.method}</span>{' '}
                  <span className="text-zinc-400">• {new Date(p.paidAt || p.createdAt).toLocaleString()}</span>
                  {p.transactionRef && <span className="text-zinc-500 font-mono"> • Ref: {p.transactionRef}</span>}
                </div>
                <div className="flex items-center gap-2">
                  <strong className="text-emerald-400">{formatCurrency(p.amount)}</strong>
                  <Badge tone={p.status === 'COMPLETED' ? 'green' : 'amber'}>{p.status}</Badge>
                  {isAdmin && p.status === 'COMPLETED' && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setRefundTarget(p);
                        setRefundReason('');
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Refund
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </Card>
      )}

      {activeTab === 'zreport' && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-extrabold text-white">End-of-Day Z-Report</h2>
            </div>
            <input
              type="date"
              value={zDate}
              onChange={(e) => setZDate(e.target.value)}
              className="h-9 rounded-xl bg-surface-2 border border-border-subtle px-3 text-white font-bold"
            />
          </div>

          {zReport && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-surface-2 p-3.5">
                <span className="text-zinc-400 block">Orders</span>
                <strong className="text-white text-lg">{zReport.ordersCount || 0}</strong>
              </div>
              <div className="rounded-xl bg-surface-2 p-3.5">
                <span className="text-zinc-400 block">Gross Sales</span>
                <strong className="text-white text-lg">{formatCurrency(zReport.grossSales || 0)}</strong>
              </div>
              <div className="rounded-xl bg-surface-2 p-3.5">
                <span className="text-zinc-400 block">Tax Collected</span>
                <strong className="text-amber-300 text-lg">{formatCurrency(zReport.taxCollected || 0)}</strong>
              </div>
              <div className="rounded-xl bg-surface-2 p-3.5">
                <span className="text-zinc-400 block">Total Collected</span>
                <strong className="text-emerald-400 text-lg">{formatCurrency(zReport.totalPayments || 0)}</strong>
              </div>
            </div>
          )}
        </Card>
      )}

      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="Refund Payment"
      >
        <form onSubmit={handleConfirmRefund} className="space-y-3.5 text-xs">
          <Input
            label="Reason for Refund *"
            required
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={refunding}>Confirm Refund</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
