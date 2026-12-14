import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  QrCode,
  ChefHat,
  Receipt,
  Sparkles,
  ArrowRight,
  Check,
  ChevronDown,
  Send,
  Users,
  BarChart3,
  Smartphone,
  ShieldCheck,
  Clock,
  Gamepad2,
  Star,
} from 'lucide-react';
import toast from 'react-hot-toast';
import BrandLogo from '../components/common/BrandLogo';
import Footer from '../components/common/Footer';
import { Button, Card, Badge, Input } from '../components/ui';
import api from '../api/axios';

const STEPS = [
  {
    num: '01',
    title: 'Scan Table QR',
    desc: 'Guests scan the smart QR stand with any phone camera — zero app install or signup friction.',
  },
  {
    num: '02',
    title: 'Order & Play While Waiting',
    desc: 'Guests customize spice, sweetness & add-ons, send tickets straight to KDS, and enjoy mind-fresh mini-games.',
  },
  {
    num: '03',
    title: 'Split Bill & Instant Review',
    desc: 'Call waiter for the bill in one tap, settle at the Cashier POS, download GST PDF invoices, and share instant dining feedback.',
  },
];

const FEATURES = [
  { title: 'Live Floor & QR Engine', desc: 'Real-time table status, instant QR generation & rotation, and table transfers.', icon: QrCode },
  { title: 'Shared Group Cart', desc: 'Multiple guests at the same table add, edit, and track dishes together live.', icon: Users },
  { title: 'Station Kitchen KDS', desc: 'Dedicated Kitchen, Bar & Pastry displays with prep timers and 80mm thermal KOT.', icon: ChefHat },
  { title: 'Cashier POS & GST Bills', desc: 'Promo coupons, split checks, mixed tender settlement, refunds & daily Z-Reports.', icon: Receipt },
  { title: 'Role & Screen Permissions', desc: 'Control exact screens per hotel and per staff member (Admin, Waiter, Kitchen, Cashier).', icon: ShieldCheck },
  { title: 'Owner Analytics & Reviews', desc: 'Peak-hour trends, completed-order issue tracking, and daily AI business briefings.', icon: BarChart3 },
];

const ROLES = [
  { role: 'Customer QR', desc: 'Multilingual menu (EN/HI/GU), spice & sweetness profile, shared cart, lounge games & bill pay.' },
  { role: 'Waiter Floor', desc: 'Approve/edit table orders, serve ready dishes, respond to waiter calls & transfer tables.' },
  { role: 'Kitchen KDS', desc: 'Live station tickets, elapsed prep timers, 10s undo, and instant out-of-stock toggles.' },
  { role: 'Cashier POS', desc: 'Open table bills, coupon discounts, split/mixed payments, GST PDF invoices & Z-Report.' },
  { role: 'Hotel Owner', desc: 'Menu & photo studio, floor layout, staff IDs & screen access, past/current orders & reviews.' },
];

const PLANS = [
  {
    code: 'STARTER',
    name: 'Starter Cafe',
    setupFee: '₹12,000',
    price: '₹499',
    period: '/month',
    desc: 'One-time ₹12,000 full website & QR setup + ₹499/month for cafes & quick-service outlets.',
    features: [
      '14-Day Free Trial Included',
      'Up to 15 Smart QR Tables',
      'Customer QR Menu + Shared Cart',
      'Waiter, Kitchen KDS & Cashier POS',
      'GST PDF Receipts & Z-Reports',
    ],
    highlighted: false,
  },
  {
    code: 'GROWTH',
    name: 'Growth Restaurant',
    setupFee: '₹12,000',
    price: '₹999',
    period: '/month',
    desc: 'One-time ₹12,000 setup + ₹999/month for full-service restaurants wanting analytics & loyalty.',
    features: [
      '14-Day Free Trial Included',
      'Up to 40 QR Tables & 3 Branches',
      'Live Floor Editor & Inventory Tracking',
      'Promo Coupons, Customer Loyalty & Reviews',
      'Custom Staff Screen Permissions',
    ],
    highlighted: true,
  },
  {
    code: 'PRO',
    name: 'Pro Hospitality',
    setupFee: '₹12,000',
    price: '₹1,999',
    period: '/month',
    desc: 'One-time ₹12,000 setup + ₹1,999/month with AI voice ordering, unlimited tables & custom domain.',
    features: [
      '14-Day Free Trial Included',
      'Unlimited Tables, Staff & Branches',
      'AI Voice Ordering & Smart Upsells',
      'Custom Domain & White-Label Ready',
      'Priority HeryxStudio Support',
    ],
    highlighted: false,
  },
];

const FAQS = [
  {
    q: 'How does pricing work for a new hotel or restaurant?',
    a: 'Every hotel starts with a 14-day free trial. There is a one-time ₹12,000 setup & onboarding fee, followed by a simple monthly subscription starting at just ₹499/month.',
  },
  {
    q: 'Can we restrict which screens each staff member can access?',
    a: 'Yes. Both the Super Admin and Hotel Owner can assign exact screen permissions (such as Kitchen + Waiter + Admin only) per package and per individual user account.',
  },
  {
    q: 'Do customers need to install an app to order?',
    a: 'No. Customers scan the table QR code in any smartphone browser to browse dishes with ingredients, spice/sweetness levels, play mini-games while waiting, and pay or review.',
  },
];

export default function LandingPage() {
  const [openFaqIdx, setOpenFaqIdx] = useState(0);
  const [leadForm, setLeadForm] = useState({
    name: '',
    email: '',
    phone: '',
    restaurantName: '',
    tablesCount: 15,
    planInterest: 'GROWTH',
    notes: '',
  });
  const [submittingLead, setSubmittingLead] = useState(false);

  const handleLeadSubmit = async (e) => {
    e.preventDefault();
    if (!leadForm.name.trim() || !leadForm.email.trim() || !leadForm.restaurantName.trim()) {
      toast.error('Please fill in your name, email, and restaurant name.');
      return;
    }
    setSubmittingLead(true);
    try {
      const res = await api.post('/public/leads', leadForm);
      toast.success(res.data.data.message);
      setLeadForm({
        name: '',
        email: '',
        phone: '',
        restaurantName: '',
        tablesCount: 15,
        planInterest: 'GROWTH',
        notes: '',
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not submit request');
    } finally {
      setSubmittingLead(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-dotted-grid text-white">
      {/* Header */}
      <header className="sticky top-0 z-30 glass-surface border-b border-border-subtle">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <BrandLogo size="md" />
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-zinc-300">
            <a href="#features" className="hover:text-white transition">Features</a>
            <a href="#pricing" className="hover:text-white transition">Pricing</a>
            <a href="#faq" className="hover:text-white transition">FAQ</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link to="/demo">
              <Button variant="secondary" size="sm">
                <QrCode className="h-3.5 w-3.5 text-accent" />
                Live Demo
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="primary" size="sm">
                Hotel Login
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-12 space-y-20">
        {/* Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="orange">14-Day Free Trial • ₹499/mo Onwards</Badge>
              <Badge tone="green">By HeryxStudio</Badge>
            </div>

            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.08]">
              <span className="text-white">Smart QR Dining &amp;</span>{' '}
              <span className="text-accent">Restaurant OS</span>
            </h1>

            <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-xl">
              Delight every guest with instant QR ordering, rich dish profiles, waiting-time
              mini-games, and post-order reviews—all synced live with your Waiter, Kitchen KDS,
              and Cashier POS.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a href="#request-demo">
                <Button size="lg">
                  Start 14-Day Free Trial
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </a>
              <Link to="/demo">
                <Button variant="secondary" size="lg">
                  Try Live QR Table
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-3 border-t border-border-subtle text-xs">
              <div>
                <p className="text-lg font-black text-white">&lt; 3 sec</p>
                <p className="text-zinc-400">QR to Menu Load</p>
              </div>
              <div>
                <p className="text-lg font-black text-accent">₹12,000</p>
                <p className="text-zinc-400">One-Time Setup</p>
              </div>
              <div>
                <p className="text-lg font-black text-emerald-400">₹499/mo</p>
                <p className="text-zinc-400">Starter Subscription</p>
              </div>
            </div>
          </motion.div>

          {/* Animated Live Floor & Guest Experience Preview */}
          <div className="lg:col-span-6">
            <Card glow className="p-5 relative overflow-hidden space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black tracking-[0.18em] uppercase text-accent">
                  LIVE KITCHEN &amp; TABLE SYNC
                </span>
                <Badge tone="green">Realtime Socket</Badge>
              </div>

              <div className="grid grid-cols-3 gap-3.5">
                {[
                  { name: 'Table T1', status: 'ORDERING', meta: '3 Guests • Cart ₹640', color: 'border-amber-400 bg-amber-500/15 text-amber-200' },
                  { name: 'Table T2', status: 'PREPARING', meta: 'ETA 08:30 • Mini-Game', color: 'border-accent bg-accent/20 text-orange-200' },
                  { name: 'Table T3', status: 'SERVED', color: 'border-emerald-400 bg-emerald-500/20 text-emerald-200', meta: '5★ Review Logged' },
                ].map((tbl, idx) => (
                  <motion.div
                    key={tbl.name}
                    animate={{ y: [0, -4, 0] }}
                    transition={{ duration: 2.6, repeat: Infinity, delay: idx * 0.35 }}
                    className={`flex flex-col items-center justify-center p-3 text-center rounded-2xl border-2 ${tbl.color}`}
                  >
                    <span className="text-sm font-black">{tbl.name}</span>
                    <span className="text-[10px] font-bold uppercase mt-1">{tbl.status}</span>
                    <span className="text-[10px] opacity-80 mt-1">{tbl.meta}</span>
                  </motion.div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                <div className="rounded-xl bg-surface-2 p-3 flex items-center gap-2.5">
                  <Gamepad2 className="h-4 w-4 text-accent shrink-0" />
                  <div>
                    <p className="font-bold text-white">Wait-Time Games</p>
                    <p className="text-[11px] text-zinc-400">Keeps guests happy while cooking</p>
                  </div>
                </div>
                <div className="rounded-xl bg-surface-2 p-3 flex items-center gap-2.5">
                  <Star className="h-4 w-4 text-amber-400 shrink-0" />
                  <div>
                    <p className="font-bold text-white">Issue Diagnostics</p>
                    <p className="text-[11px] text-zinc-400">Pinpoints food or service issues</p>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </section>

        {/* How It Works */}
        <section className="space-y-6">
          <div className="text-center space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">How It Works</h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              From QR scan to kitchen plate, billing, and verified review
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((st) => (
              <Card key={st.num} className="p-6 space-y-2.5">
                <span className="text-xs font-black tracking-widest text-accent">{st.num}</span>
                <h3 className="text-xl font-extrabold text-white">{st.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{st.desc}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Feature Grid */}
        <section id="features" className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white text-center">
            Everything Your Hotel Needs in One System
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((f) => (
              <Card key={f.title} className="p-5 space-y-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent border border-accent/30">
                  <f.icon className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-white">{f.title}</h3>
                <p className="text-xs text-zinc-400 leading-relaxed">{f.desc}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Role Cards */}
        <section className="space-y-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white text-center">
            Dedicated Workspaces for Every Role
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {ROLES.map((r) => (
              <Card key={r.role} className="p-4 space-y-1.5">
                <Badge tone="orange">{r.role}</Badge>
                <p className="text-xs text-zinc-400 leading-relaxed pt-1">{r.desc}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* 3 Relevant Pricing Plans (₹12,000 Setup + Low Monthly Packages) */}
        <section id="pricing" className="space-y-6">
          <div className="text-center space-y-1.5">
            <Badge tone="orange">14-Day Free Trial on Every Hotel</Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              Simple, Hotel-Friendly Pricing
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              One-time <strong>₹12,000</strong> full setup &amp; launch + affordable monthly subscription
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PLANS.map((plan) => (
              <Card
                key={plan.name}
                glow={plan.highlighted}
                className="p-6 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-extrabold text-white">{plan.name}</h3>
                    {plan.highlighted && <Badge tone="orange">Best Value</Badge>}
                  </div>
                  <div className="space-y-0.5">
                    <div>
                      <span className="text-3xl font-black text-white">{plan.price}</span>
                      <span className="text-xs text-zinc-400">{plan.period}</span>
                    </div>
                    <p className="text-[11px] font-bold text-accent">
                      + {plan.setupFee} one-time setup
                    </p>
                  </div>
                  <p className="text-xs text-zinc-400">{plan.desc}</p>
                  <ul className="space-y-2 pt-2 text-xs text-zinc-200">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-accent shrink-0" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href="#request-demo"
                  onClick={() => setLeadForm((p) => ({ ...p, planInterest: plan.code }))}
                  className="block"
                >
                  <Button
                    variant={plan.highlighted ? 'primary' : 'secondary'}
                    className="w-full"
                  >
                    Start 14-Day Trial ({plan.name})
                  </Button>
                </a>
              </Card>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="space-y-4 max-w-3xl mx-auto w-full">
          <h2 className="text-2xl font-extrabold text-white text-center">
            Frequently Asked Questions
          </h2>
          <div className="space-y-2.5">
            {FAQS.map((item, idx) => {
              const open = openFaqIdx === idx;
              return (
                <Card key={item.q} className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(open ? -1 : idx)}
                    className="flex w-full items-center justify-between p-4 text-left text-sm font-bold text-white cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-accent transition-transform ${
                        open ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {open && (
                    <div className="px-4 pb-4 text-xs text-zinc-400 leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        </section>

        {/* Demo Request Form */}
        <section id="request-demo" className="max-w-2xl mx-auto w-full">
          <Card glow className="p-6 sm:p-8 space-y-4">
            <div className="text-center space-y-1">
              <Badge tone="orange">14-Day Free Trial Onboarding</Badge>
              <h2 className="text-2xl font-extrabold text-white">Launch Your Hotel on Aapka Waiter</h2>
              <p className="text-xs text-zinc-400">
                Share your hotel details and we will activate your 14-day trial workspace right away.
              </p>
            </div>

            <form onSubmit={handleLeadSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Your Name *"
                  required
                  value={leadForm.name}
                  onChange={(e) => setLeadForm((p) => ({ ...p, name: e.target.value }))}
                />
                <Input
                  label="Work Email *"
                  type="email"
                  required
                  value={leadForm.email}
                  onChange={(e) => setLeadForm((p) => ({ ...p, email: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Restaurant / Hotel Name *"
                  required
                  value={leadForm.restaurantName}
                  onChange={(e) => setLeadForm((p) => ({ ...p, restaurantName: e.target.value }))}
                />
                <Input
                  label="Phone Number"
                  value={leadForm.phone}
                  onChange={(e) => setLeadForm((p) => ({ ...p, phone: e.target.value }))}
                />
              </div>

              <textarea
                rows={2}
                value={leadForm.notes}
                onChange={(e) => setLeadForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Number of tables, package preference (Starter ₹499 / Growth ₹999 / Pro ₹1,999), or questions..."
                className="w-full rounded-xl bg-surface-2 border border-border-subtle p-3 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-accent"
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={submittingLead}
                className="w-full"
              >
                <Send className="h-4 w-4" />
                Request 14-Day Trial Setup
              </Button>
            </form>
          </Card>
        </section>
      </main>

      <Footer />
    </div>
  );
}
