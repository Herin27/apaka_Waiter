import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Layers,
  CreditCard,
  LifeBuoy,
  Megaphone,
  ScrollText,
  Users,
  Settings,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useSuperAuthStore } from '../store/useSuperAuthStore';
import SetupLinkBox from '../components/common/SetupLinkBox';
import { Badge } from '../components/ui';

const NAV_ITEMS = [
  { label: 'Overview', to: '/dashboard/super', icon: LayoutDashboard, end: true },
  { label: 'Hotels', to: '/dashboard/super/hotels', icon: Building2 },
  { label: 'Hotel Health', to: '/dashboard/super/health', icon: LifeBuoy },
  { label: 'Renewals', to: '/dashboard/super/renewals', icon: CreditCard },
  { label: 'Earnings', to: '/dashboard/super/earnings', icon: CreditCard },
  { label: 'Menu Templates', to: '/dashboard/super/templates', icon: ScrollText },
  { label: 'Domains', to: '/dashboard/super/domains', icon: Building2 },
  { label: 'Plans', to: '/dashboard/super/plans', icon: Layers },
  { label: 'Subscriptions & Billing', to: '/dashboard/super/billing', icon: CreditCard },
  { label: 'Support', to: '/dashboard/super/support', icon: LifeBuoy },
  { label: 'Announcements', to: '/dashboard/super/announcements', icon: Megaphone },
  { label: 'Audit Logs', to: '/dashboard/super/audit-logs', icon: ScrollText },
  { label: 'Team', to: '/dashboard/super/team', icon: Users },
  { label: 'Settings', to: '/dashboard/super/settings', icon: Settings },
  { label: 'Company', to: '/dashboard/super/company', icon: Building2 },
];

export default function SuperLayout() {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const { superUser, logout } = useSuperAuthStore();

  const handleLogout = async () => {
    await logout();
    navigate('/super/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-bg-primary text-white flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 bg-surface-1 border-b lg:border-b-0 lg:border-r border-border-subtle p-4 flex flex-col justify-between">
        <div className="space-y-5">
          <button type="button" onClick={() => setMenuOpen(!menuOpen)} className="lg:hidden w-full rounded-xl border border-border-subtle px-3 py-2 text-sm font-bold">
            {menuOpen ? '✕ Close' : '☰ Menu'}
          </button>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-accent" />
              <span className="text-sm font-black tracking-tight text-white">
                HeryxStudio <span className="text-accent">Control</span>
              </span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Badge tone="orange">{superUser?.superRole || 'OWNER'}</Badge>
              <span className="text-[11px] text-zinc-400 truncate">{superUser?.email}</span>
            </div>
          </div>

          <nav onClick={() => setMenuOpen(false)} className={`${menuOpen ? 'grid' : 'hidden'} grid-cols-2 sm:grid-cols-3 lg:grid lg:grid-cols-1 gap-1.5`}>
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                    isActive
                      ? 'bg-accent text-white shadow-sm'
                      : 'text-zinc-400 hover:bg-surface-2 hover:text-white'
                  }`
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="pt-4 mt-4 border-t border-border-subtle space-y-3">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-red-400 hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
          <p className="text-[10px] text-zinc-500 text-center">
            Designed &amp; Developed by HeryxStudio
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-7 overflow-x-hidden">
        <Outlet />
        <SetupLinkBox />
      </main>
    </div>
  );
}
