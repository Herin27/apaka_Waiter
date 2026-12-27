import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ToastProvider from './components/ui/ToastProvider';
import PwaUpdatePrompt from './components/common/PwaUpdatePrompt';
import PastDueBanner from './components/common/PastDueBanner';
import ImpersonationBanner from './components/common/ImpersonationBanner';
import AnnouncementBanner from './components/common/AnnouncementBanner';
import ProtectedRoute from './components/common/ProtectedRoute';
import SuperRoute from './components/common/SuperRoute';
import CustomerLayout from './layouts/CustomerLayout';
import DashboardLayout from './layouts/DashboardLayout';
import SuperLayout from './layouts/SuperLayout';
import LandingPage from './pages/LandingPage';
import DemoModePage from './pages/DemoModePage';
import LoginPage from './pages/LoginPage';
import SuperLoginPage from './pages/SuperLoginPage';
import SuperAuditLogsPage from './pages/SuperAuditLogsPage';
import SuperSettingsPage from './pages/SuperSettingsPage';
import SuperBillingPage from './pages/SuperBillingPage';
import SuperHotelInspectPage from './pages/SuperHotelInspectPage';
import SuperCreateHotelPage from './pages/SuperCreateHotelPage';
import SuperOverviewPage from './pages/SuperOverviewPage';
import SuperSupportAndAnnouncementsPage from './pages/SuperSupportAndAnnouncementsPage';
import SuspendedPage from './pages/SuspendedPage';
import CustomerMenuPage from './pages/CustomerMenuPage';
import WaiterDashboardPage from './pages/WaiterDashboardPage';
import KitchenDashboardPage from './pages/KitchenDashboardPage';
import CashierDashboardPage from './pages/CashierDashboardPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminFloorEditorPage from './pages/AdminFloorEditorPage';
import AdminMenuPage from './pages/AdminMenuPage';
import AdminTablesPage from './pages/AdminTablesPage';
import AdminStaffPage from './pages/AdminStaffPage';
import AdminSettingsPage from './pages/AdminSettingsPage';
import AdminCouponsPage from './pages/AdminCouponsPage';
import AdminActivityLogsPage from './pages/AdminActivityLogsPage';
import AdminAnalyticsPage from './pages/AdminAnalyticsPage';
import BillDesk from './components/billing/BillDesk';
import SetPasswordPage from './pages/SetPasswordPage';
import SuperTemplatesPage from './pages/SuperTemplatesPage';
import SuperDomainsPage from './pages/SuperDomainsPage';
import SuperEarningsPage from './pages/SuperEarningsPage';
import SuperHotelsPage from './pages/SuperHotelsPage';
import SuperHealthPage from './pages/SuperHealthPage';
import SuperCompanyPage from './pages/SuperCompanyPage';
import HelpPage from './pages/HelpPage';
import ParcelPage from './pages/ParcelPage';
import AdminExtrasPage from './pages/AdminExtrasPage';
import AdminReportsPage from './pages/AdminReportsPage';
import AdminInventoryPage from './pages/AdminInventoryPage';
import AdminFeedbackPage from './pages/AdminFeedbackPage';
import AdminCustomersPage from './pages/AdminCustomersPage';
import AdminBillingPage from './pages/AdminBillingPage';
import AdminAccessLogPage from './pages/AdminAccessLogPage';
import SuperAdminPage from './pages/SuperAdminPage';
import { initAudioUnlockListener } from './utils/sound';
import { useAuthStore } from './store/useAuthStore';

export default function App() {
  const fetchMe = useAuthStore((s) => s.fetchMe);

  useEffect(() => {
    const cleanupAudio = initAudioUnlockListener();
    fetchMe();
    return cleanupAudio;
  }, [fetchMe]);

  return (
    <BrowserRouter>
      <ToastProvider />
      <PwaUpdatePrompt />
      <ImpersonationBanner />
      <AnnouncementBanner />
      <PastDueBanner />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/demo" element={<DemoModePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/suspended" element={<SuspendedPage />} />
        <Route path="/super/login" element={<SuperLoginPage />} />
        <Route path="/set-password" element={<SetPasswordPage />} />

        <Route element={<CustomerLayout />}>
          <Route path="/t/:branchSlug/:token" element={<CustomerMenuPage />} />
        </Route>

        <Route
          path="/dashboard/super"
          element={
            <SuperRoute>
              <SuperLayout />
            </SuperRoute>
          }
        >
          <Route index element={<SuperOverviewPage />} />
          <Route path="hotels" element={<SuperAdminPage />} />
          <Route path="hotels/tools" element={<SuperHotelsPage />} />
          <Route path="hotels/new" element={<SuperCreateHotelPage />} />
          <Route path="hotels/:id/inspect" element={<SuperHotelInspectPage />} />
          <Route path="plans" element={<SuperBillingPage />} />
          <Route path="billing" element={<SuperBillingPage />} />
          <Route path="support" element={<SuperSupportAndAnnouncementsPage />} />
          <Route path="announcements" element={<SuperSupportAndAnnouncementsPage />} />
          <Route
            path="audit-logs"
            element={
              <SuperRoute allowedSuperRoles={['OWNER']}>
                <SuperAuditLogsPage />
              </SuperRoute>
            }
          />
          <Route
            path="team"
            element={
              <SuperRoute allowedSuperRoles={['OWNER']}>
                <SuperSettingsPage />
              </SuperRoute>
            }
          />
          <Route path="settings" element={<SuperSettingsPage />} />
          <Route path="earnings" element={<SuperEarningsPage />} />
          <Route path="templates" element={<SuperTemplatesPage />} />
          <Route path="domains" element={<SuperDomainsPage />} />
          <Route path="health" element={<SuperHealthPage />} />
          <Route path="renewals" element={<SuperHealthPage />} />
          <Route path="company" element={<SuperCompanyPage />} />
        </Route>

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={['superadmin', 'admin', 'waiter', 'kitchen', 'cashier']}>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/login" replace />} />

          <Route
            path="waiter"
            element={
              <ProtectedRoute screenKey="waiter" allowedRoles={['waiter', 'admin', 'superadmin']}>
                <WaiterDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="kitchen"
            element={
              <ProtectedRoute screenKey="kitchen" allowedRoles={['kitchen', 'admin', 'superadmin']}>
                <KitchenDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="cashier"
            element={
              <ProtectedRoute screenKey="cashier" allowedRoles={['cashier', 'admin', 'superadmin']}>
                <CashierDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="admin"
            element={
              <ProtectedRoute screenKey="admin" allowedRoles={['admin', 'superadmin']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/billing"
            element={
              <ProtectedRoute screenKey="billing" allowedRoles={['admin', 'superadmin']}>
                <AdminBillingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/access-logs"
            element={
              <ProtectedRoute screenKey="logs" allowedRoles={['admin', 'superadmin']}>
                <AdminAccessLogPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/analytics"
            element={
              <ProtectedRoute screenKey="analytics" allowedRoles={['admin', 'superadmin']}>
                <AdminAnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="help"
            element={
              <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
                <HelpPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="parcel"
            element={
              <ProtectedRoute allowedRoles={['cashier', 'waiter', 'admin', 'superadmin']}>
                <ParcelPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="bills"
            element={
              <ProtectedRoute allowedRoles={['waiter', 'cashier', 'admin', 'superadmin']}>
                <BillDesk />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/extras"
            element={
              <ProtectedRoute screenKey="tables" allowedRoles={['admin', 'superadmin']}>
                <AdminExtrasPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/reports"
            element={
              <ProtectedRoute screenKey="analytics" allowedRoles={['admin', 'superadmin']}>
                <AdminReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/floor"
            element={
              <ProtectedRoute screenKey="floor" allowedRoles={['admin', 'superadmin']}>
                <AdminFloorEditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/menu"
            element={
              <ProtectedRoute screenKey="menu" allowedRoles={['admin', 'superadmin']}>
                <AdminMenuPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/inventory"
            element={
              <ProtectedRoute screenKey="inventory" allowedRoles={['admin', 'kitchen', 'superadmin']}>
                <AdminInventoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/tables"
            element={
              <ProtectedRoute screenKey="tables" allowedRoles={['admin', 'superadmin']}>
                <AdminTablesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/staff"
            element={
              <ProtectedRoute screenKey="staff" allowedRoles={['admin', 'superadmin']}>
                <AdminStaffPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/coupons"
            element={
              <ProtectedRoute screenKey="coupons" allowedRoles={['admin', 'superadmin']}>
                <AdminCouponsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/customers"
            element={
              <ProtectedRoute screenKey="customers" allowedRoles={['admin', 'superadmin']}>
                <AdminCustomersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/feedback"
            element={
              <ProtectedRoute screenKey="feedback" allowedRoles={['admin', 'superadmin']}>
                <AdminFeedbackPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/settings"
            element={
              <ProtectedRoute screenKey="settings" allowedRoles={['admin', 'superadmin']}>
                <AdminSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="admin/logs"
            element={
              <ProtectedRoute screenKey="logs" allowedRoles={['admin', 'superadmin']}>
                <AdminActivityLogsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={
          <div className="min-h-screen flex flex-col items-center justify-center bg-[#0B0B0C] text-white px-4 text-center space-y-4">
            <h1 className="text-6xl font-extrabold text-[#E8591A]">404</h1>
            <p className="text-xl font-bold">Page Not Found</p>
            <p className="text-sm text-zinc-400 max-w-md">The page you are looking for does not exist or has been moved.</p>
            <a href="/" className="inline-flex items-center rounded-xl bg-[#E8591A] px-5 py-2.5 text-sm font-bold text-white hover:opacity-90 transition">Go Back Home</a>
          </div>
        } />
      </Routes>
    </BrowserRouter>
  );
}
