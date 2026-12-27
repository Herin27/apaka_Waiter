import LanguageSwitcher from '../components/common/LanguageSwitcher';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  Utensils,
  ChefHat,
  Receipt,
  BookOpen,
  QrCode,
  Map as MapIcon,
  Users,
  Tag,
  Settings,
  History,
  BarChart3,
  Package,
  MessageSquareHeart,
  Award,
  CreditCard,
  Volume2,
  VolumeX,
  LogOut,
  Menu,
  X,
  CloudOff,
} from 'lucide-react';
import toast from 'react-hot-toast';
import BrandLogo from '../components/common/BrandLogo';
import Footer from '../components/common/Footer';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore } from '../store/useUIStore';
import { disconnectSocket } from '../api/socket';
import { unlockAudio } from '../utils/sound';
import { getOfflineQueue, replayOfflineQueue } from '../utils/offlineQueue';
import { computeEffectiveScreens } from '../utils/screenPermissions';
import { cn } from '../utils/cn';

const GROUPS = ['Daily Work', 'Reports', 'Setup'];
const DAILY = ['Home', 'Waiter', 'Kitchen', 'Counter', 'Bills', 'Parcel'];
const REPORTING = ['Reports', 'Analytics', 'Customers', 'Feedback', 'Activity Logs'];
const groupOf = (label) => (DAILY.includes(label) ? 'Daily Work' : REPORTING.includes(label) ? 'Reports' : 'Setup');

const NAV_ITEMS = [
  {
    key: 'waiter',
    label: 'Waiter',
    to: '/dashboard/waiter',
    icon: Utensils,
    roles: ['waiter', 'admin', 'superadmin'],
  },
  {
    key: 'kitchen',
    label: 'Kitchen',
    to: '/dashboard/kitchen',
    icon: ChefHat,
    roles: ['kitchen', 'admin', 'superadmin'],
  },
  {
    key: 'cashier',
    label: 'Counter',
    to: '/dashboard/cashier',
    icon: Receipt,
    roles: ['cashier', 'admin', 'superadmin'],
  },
  {
    key: 'admin',
    label: 'Home',
    to: '/dashboard/admin',
    end: true,
    icon: LayoutDashboard,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'analytics',
    label: 'Analytics',
    to: '/dashboard/admin/analytics',
    icon: BarChart3,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'analytics',
    label: 'Reports',
    to: '/dashboard/admin/reports',
    icon: BarChart3,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'tables',
    label: 'Extras',
    to: '/dashboard/admin/extras',
    icon: Award,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'waiter',
    label: 'Bills',
    to: '/dashboard/bills',
    icon: CreditCard,
    roles: ['waiter'],
  },
  {
    key: 'cashier',
    label: 'Parcel',
    to: '/dashboard/parcel',
    icon: Receipt,
    roles: ['cashier', 'admin', 'superadmin'],
  },
  {
    key: 'waiter',
    label: 'Parcel',
    to: '/dashboard/parcel',
    icon: Receipt,
    roles: ['waiter'],
  },
  {
    key: 'settings',
    label: 'Help',
    to: '/dashboard/help',
    icon: Award,
    roles: ['admin'],
  },
  {
    key: 'floor',
    label: 'Floor Editor',
    to: '/dashboard/admin/floor',
    icon: MapIcon,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'menu',
    label: 'Menu Manager',
    to: '/dashboard/admin/menu',
    icon: BookOpen,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'inventory',
    label: 'Inventory',
    to: '/dashboard/admin/inventory',
    icon: Package,
    roles: ['admin', 'kitchen', 'superadmin'],
  },
  {
    key: 'tables',
    label: 'Tables & QR',
    to: '/dashboard/admin/tables',
    icon: QrCode,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'staff',
    label: 'Staff & Roles',
    to: '/dashboard/admin/staff',
    icon: Users,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'coupons',
    label: 'Coupons',
    to: '/dashboard/admin/coupons',
    icon: Tag,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'customers',
    label: 'Customers',
    to: '/dashboard/admin/customers',
    icon: Award,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'feedback',
    label: 'Feedback',
    to: '/dashboard/admin/feedback',
    icon: MessageSquareHeart,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'billing',
    label: 'Billing',
    to: '/dashboard/admin/billing',
    icon: CreditCard,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'settings',
    label: 'Settings',
    to: '/dashboard/admin/settings',
    icon: Settings,
    roles: ['admin', 'superadmin'],
  },
  {
    key: 'logs',
    label: 'Activity Logs',
    to: '/dashboard/admin/logs',
    icon: History,
    roles: ['admin', 'superadmin'],
  },
];

export default function DashboardLayout() {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);

  const { user, logout } = useAuthStore();
  const { soundEnabled, toggleSound, socketConnected } = useUIStore();

  const effectiveScreens = user
    ? Array.isArray(user.allowedScreens) && user.allowedScreens.length > 0
      ? user.allowedScreens
      : computeEffectiveScreens({ user, restaurant: user.restaurant })
    : [];

  const allowedNav = NAV_ITEMS.filter(
    (item) =>
      item.roles.includes(user?.role) &&
      (user?.role === 'superadmin' || effectiveScreens.includes(item.key))
  );

  useEffect(() => {
    getOfflineQueue().then((q) => setQueuedCount(q.length));

    const handleQueueChange = (e) => {
      setQueuedCount(e.detail?.count ?? 0);
    };

    const handleOnline = async () => {
      const result = await replayOfflineQueue();
      if (result.replayed > 0) {
        toast.success(`Synced ${result.replayed} offline action(s)`);
      }
      const q = await getOfflineQueue();
      setQueuedCount(q.length);
    };

    window.addEventListener('offline-queue:changed', handleQueueChange);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline-queue:changed', handleQueueChange);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const handleToggleSound = () => {
    unlockAudio();
    toggleSound();
  };

  const handleLogout = async () => {
    disconnectSocket();
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex bg-bg-primary text-white">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 shrink-0 bg-surface-1 border-r border-border-subtle flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div>
          <div className="h-16 px-5 flex items-center justify-between border-b border-border-subtle">
            <BrandLogo />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden text-zinc-400 hover:text-white cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1 overflow-y-auto max-h-[calc(100vh-10rem)]">
            {GROUPS.filter((group) => allowedNav.some((item) => groupOf(item.label) === group)).map((group) => (
              <div key={group} className="space-y-1">
                <p className="px-3.5 pt-3 text-[10px] font-bold uppercase tracking-wider text-zinc-500">{group}</p>
            {allowedNav.filter((item) => groupOf(item.label) === group).map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
                      isActive
                        ? 'bg-accent text-white shadow-orange-sm font-semibold'
                        : 'text-zinc-400 hover:text-white hover:bg-surface-2'
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
              </div>
            ))}
          </nav>
        </div>

        <div className="p-4 border-t border-border-subtle space-y-2">
          <div className="text-[11px] text-zinc-400 truncate">
            {user?.restaurant?.name || 'Restaurant Workspace'}
          </div>
          <div className="text-[10px] text-zinc-500">
            Designed &amp; Developed by HeryxStudio
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 bg-surface-1/90 backdrop-blur-md border-b border-border-subtle flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden text-zinc-300 hover:text-white cursor-pointer"
              aria-label="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              {user?.restaurant?.name || 'Aapka Waiter'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {queuedCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-xl bg-amber-500/15 border border-amber-500/40 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                <CloudOff className="h-3.5 w-3.5" />
                {queuedCount} queued
              </span>
            )}

            <style>{'.lang-float{display:none}'}</style>
            <LanguageSwitcher inline />

            <div
              className="flex items-center gap-2 rounded-xl bg-surface-2 border border-border-subtle px-3 py-1.5 text-xs"
              title={socketConnected ? 'Realtime connected' : 'Realtime disconnected'}
            >
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  socketConnected ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
                )}
              />
              <span className="hidden sm:inline text-zinc-300 font-medium">
                {socketConnected ? 'Live' : 'Offline'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundEnabled ? 'Mute alert sounds' : 'Unmute alert sounds'}
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-xl border transition cursor-pointer',
                soundEnabled
                  ? 'bg-accent/15 border-accent/40 text-accent'
                  : 'bg-surface-2 border-border-subtle text-zinc-500 hover:text-zinc-300'
              )}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2 rounded-xl bg-surface-2 border border-border-subtle px-3 py-1.5">
              <span className="text-xs font-semibold text-white">{user?.name}</span>
              <span className="rounded-md bg-accent/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-accent">
                {user?.role}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Logout"
              className="flex h-9 items-center gap-1.5 rounded-xl bg-surface-2 hover:bg-red-500/15 border border-border-subtle hover:border-red-500/35 px-3 text-xs font-medium text-zinc-300 hover:text-red-400 transition cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>

        <Footer />
      </div>
    </div>
  );
}
