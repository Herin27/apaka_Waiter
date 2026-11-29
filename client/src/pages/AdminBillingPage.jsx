import { useCallback, useEffect, useState } from 'react';
import { CreditCard, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { Button, Card, Badge } from '../components/ui';
import { formatCurrency } from '../utils/formatters';

export default function AdminBillingPage() {
  const [data, setData] = useState(null);
  const [payingId, setPayingId] = useState(null);

  const fetchBilling = useCallback(async () => {
    try {
      const res = await api.get('/admin/billing');
      setData(res.data.data);
    } catch {
      toast.error('Failed to load subscription billing');
    }
  }, []);

  useEffect(() => {
    fetchBilling();
  }, [fetchBilling]);

  const handlePayNow = async (invoice) => {
    setPayingId(invoice._id);
    try {
      const orderRes = await api.post('/admin/billing/pay', { invoiceId: invoice._id });
      const payload = orderRes.data.data;

      if (payload.mockMode || !window.Razorpay) {
        await api.post('/admin/billing/verify', {
          invoiceId: invoice._id,
          razorpayOrderId: payload.razorpayOrderId,
          razorpayPaymentId: `pay_test_${Date.now()}`,
          razorpaySignature: 'test_sig',
        });
        toast.success('Invoice paid & subscription active!');
        fetchBilling();
        return;
      }

      const rzp = new window.Razorpay({
        key: payload.keyId,
        amount: payload.amountPaise,
        currency: 'INR',
        name: 'Aapka Waiter — HeryxStudio',
        description: `Invoice ${invoice.invoiceNo}`,
        order_id: payload.razorpayOrderId,
        handler: async (resp) => {
          await api.post('/admin/billing/verify', {
            invoiceId: invoice._id,
            razorpayOrderId: resp.razorpay_order_id,
            razorpayPaymentId: resp.razorpay_payment_id,
            razorpaySignature: resp.razorpay_signature,
          });
          toast.success('Payment verified! Subscription active.');
          fetchBilling();
        },
      });
      rzp.open();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Payment initiation failed');
    } finally {
      setPayingId(null);
    }
  };

  const rest = data?.restaurant;
  const invoices = data?.invoices || [];

  return (
    <div className="space-y-6">
      <Card glow className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CreditCard className="h-5 w-5 text-accent" />
          <div>
            <h1 className="text-lg font-extrabold text-white">Plan &amp; Subscription Billing</h1>
            <p className="text-xs text-zinc-400">
              Manage your HeryxStudio subscription, due dates &amp; invoices
            </p>
          </div>
        </div>
        {rest && <Badge tone="orange">{rest.planCode || 'GROWTH'} • {rest.status}</Badge>}
      </Card>

      <div className="space-y-2.5">
        {invoices.map((inv) => (
          <Card key={inv._id} className="p-4 flex items-center justify-between gap-3 text-xs">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-white">{inv.invoiceNo}</span>
                <Badge tone={inv.status === 'PAID' ? 'green' : 'amber'}>{inv.status}</Badge>
              </div>
              <p className="text-zinc-400 mt-0.5">
                Amount: <strong className="text-white">{formatCurrency(inv.total)}</strong> • Due:{' '}
                {new Date(inv.dueDate).toLocaleDateString()}
              </p>
            </div>
            {inv.status !== 'PAID' && inv.status !== 'VOID' && (
              <Button
                size="sm"
                variant="primary"
                loading={payingId === inv._id}
                onClick={() => handlePayNow(inv)}
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Pay Now
              </Button>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
