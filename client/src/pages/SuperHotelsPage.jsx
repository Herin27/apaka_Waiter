import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Plus,
  Search,
  PauseCircle,
  PlayCircle,
  KeyRound,
  Mail,
  Trash2,
  Eye,
  Database,
  Save,
  UserPlus,
  Shield,
  Utensils,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { superApi } from '../store/useSuperAuthStore';
import { Button, Card, Badge, Input, Modal } from '../components/ui';
import { formatCurrency } from '../utils/formatters';
import { ALL_SCREENS, ROLE_DEFAULT_SCREENS } from '../utils/screenPermissions';

const STATUS_TONE = {
  ACTIVE: 'green',
  TRIAL: 'amber',
  PAST_DUE: 'amber',
  SUSPENDED: 'red',
  CANCELLED: 'zinc',
};

const DETAIL_TABS = [
  'overview',
  'users & screens',
  'branches & tables',
  'menu',
  'orders & payments',
  'subscription & limits',
  'activity',
  'danger',
];

export default function SuperHotelsPage() {
  const [hotels, setHotels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  // Multi-step Add Hotel Wizard state
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [creating, setCreating] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);
  const [wizardForm, setWizardForm] = useState({
    restaurantName: '',
    slug: '',
    city: '',
    address: '',
    gstin: '',
    fssai: '',
    tablesCount: 4,
    menuTemplate: 'CAFE',
    planCode: 'GROWTH',
    trialDays: 14,
    ownerName: '',
    ownerEmail: '',
    ownerPassword: '',
    ownerPhone: '',
    allowedScreens: ALL_SCREENS.map((s) => s.key),
  });
  const [draftMenuItem, setDraftMenuItem] = useState({ name: '', price: '', isVeg: true });
  const [initialMenuItems, setInitialMenuItems] = useState([]);
  const [draftStaffUser, setDraftStaffUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'waiter',
    allowedScreens: ['waiter'],
  });
  const [initialStaff, setInitialStaff] = useState([]);

  // Hotel Detail Modal + User Screen Permissions + Config Edit + Lifecycle Modal
  const [selectedHotel, setSelectedHotel] = useState(null);
  const [detailTab, setDetailTab] = useState('overview');
  const [editingUserId, setEditingUserId] = useState(null);
  const [userScreenDraft, setUserScreenDraft] = useState([]);
  const [newHotelUser, setNewHotelUser] = useState({
    name: '',
    email: '',
    password: '',
    role: 'waiter',
    allowedScreens: ['waiter'],
  });
  const [addingHotelUser, setAddingHotelUser] = useState(false);

  const [editConfig, setEditConfig] = useState({
    name: '',
    city: '',
    address: '',
    gstin: '',
    fssai: '',
    planCode: 'GROWTH',
    notes: '',
    maxBranches: 5,
    maxTables: 50,
    maxStaff: 30,
    maxMenuItems: 300,
    allowedScreens: ALL_SCREENS.map((s) => s.key),
    featureFlags: {},
  });
  const [savingConfig, setSavingConfig] = useState(false);

  const [actionModal, setActionModal] = useState(null);
  const [reasonInput, setReasonInput] = useState('');
  const [daysInput, setDaysInput] = useState(5);
  const [confirmSlugInput, setConfirmSlugInput] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const fetchHotels = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (planFilter) params.set('plan', planFilter);
      const res = await superApi.get(`/super/restaurants?${params.toString()}`);
      setHotels(res.data.data.restaurants || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load hotels');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, planFilter]);

  useEffect(() => {
    fetchHotels();
  }, [fetchHotels]);

  const openHotelDetail = async (id) => {
    try {
      const res = await superApi.get(`/super/restaurants/${id}`);
      const detail = res.data.data;
      const r = detail.restaurant;
      setSelectedHotel(detail);
      setEditingUserId(null);
      setEditConfig({
        name: r.name || '',
        city: r.city || '',
        address: r.address || '',
        gstin: r.gstin || '',
        fssai: r.fssai || '',
        planCode: r.planCode || 'GROWTH',
        notes: r.notes || '',
        maxBranches: r.limits?.maxBranches ?? 5,
        maxTables: r.limits?.maxTables ?? 50,
        maxStaff: r.limits?.maxStaff ?? 30,
        maxMenuItems: r.limits?.maxMenuItems ?? 300,
        allowedScreens: Array.isArray(r.allowedScreens) && r.allowedScreens.length > 0
          ? r.allowedScreens
          : ALL_SCREENS.map((s) => s.key),
        featureFlags: { ...(r.featureFlags || {}) },
      });
      setDetailTab('overview');
    } catch {
      toast.error('Failed to load hotel details');
    }
  };

  const toggleWizardScreen = (key) => {
    setWizardForm((prev) => {
      const exists = prev.allowedScreens.includes(key);
      return {
        ...prev,
        allowedScreens: exists
          ? prev.allowedScreens.filter((k) => k !== key)
          : [...prev.allowedScreens, key],
      };
    });
  };

  const handleAddDraftMenuItem = () => {
    if (!draftMenuItem.name.trim()) return;
    setInitialMenuItems((prev) => [
      ...prev,
      {
        name: draftMenuItem.name.trim(),
        price: Number(draftMenuItem.price || 0),
        isVeg: Boolean(draftMenuItem.isVeg),
      },
    ]);
    setDraftMenuItem({ name: '', price: '', isVeg: true });
  };

  const handleAddDraftStaff = () => {
    if (!draftStaffUser.name.trim() || !draftStaffUser.email.trim()) return;
    setInitialStaff((prev) => [
      ...prev,
      {
        ...draftStaffUser,
        name: draftStaffUser.name.trim(),
        email: draftStaffUser.email.trim().toLowerCase(),
      },
    ]);
    setDraftStaffUser({
      name: '',
      email: '',
      password: '',
      role: 'waiter',
      allowedScreens: ['waiter'],
    });
  };

  const handleWizardCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await superApi.post('/super/restaurants', {
        ...wizardForm,
        tablesCount: Number(wizardForm.tablesCount || 1),
        initialMenuItems,
        initialStaff,
      });
      setCreatedResult(res.data.data);
      toast.success(`Hotel "${wizardForm.restaurantName}" onboarded with custom credentials!`);
      fetchHotels();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Onboarding failed');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveHotelConfig = async (e) => {
    e.preventDefault();
    if (!selectedHotel?.restaurant?._id) return;
    setSavingConfig(true);
    try {
      await superApi.patch(`/super/restaurants/${selectedHotel.restaurant._id}`, {
        name: editConfig.name,
        city: editConfig.city,
        address: editConfig.address,
        gstin: editConfig.gstin,
        fssai: editConfig.fssai,
        planCode: editConfig.planCode,
        notes: editConfig.notes,
        allowedScreens: editConfig.allowedScreens,
        limits: {
          maxBranches: Number(editConfig.maxBranches),
          maxTables: Number(editConfig.maxTables),
          maxStaff: Number(editConfig.maxStaff),
          maxMenuItems: Number(editConfig.maxMenuItems),
        },
        featureFlags: editConfig.featureFlags,
        note: 'Updated hotel profile, screen access, limits & feature flags',
      });
      toast.success('Hotel settings, package & screen access saved');
      fetchHotels();
      openHotelDetail(selectedHotel.restaurant._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save hotel settings');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCreateHotelUser = async (e) => {
    e.preventDefault();
    if (!selectedHotel?.restaurant?._id) return;
    setAddingHotelUser(true);
    try {
      const res = await superApi.post(`/super/restaurants/${selectedHotel.restaurant._id}/users`, newHotelUser);
      const created = res.data.data.user;
      toast.success(`Created ${created.email} | Password: ${created.password}`, { duration: 10000 });
      setNewHotelUser({
        name: '',
        email: '',
        password: '',
        role: 'waiter',
        allowedScreens: ['waiter'],
      });
      openHotelDetail(selectedHotel.restaurant._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not create hotel user');
    } finally {
      setAddingHotelUser(false);
    }
  };

  const handleSaveUserScreenPermissions = async (userId) => {
    if (!selectedHotel?.restaurant?._id) return;
    try {
      await superApi.patch(
        `/super/restaurants/${selectedHotel.restaurant._id}/users/${userId}/permissions`,
        { allowedScreens: userScreenDraft }
      );
      toast.success('Updated user screen permissions');
      setEditingUserId(null);
      openHotelDetail(selectedHotel.restaurant._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update user permissions');
    }
  };

  const handleExecuteLifecycleAction = async (e) => {
    e.preventDefault();
    if (!actionModal?.hotel) return;
    const hId = actionModal.hotel._id;
    setSubmittingAction(true);

    try {
      if (actionModal.type === 'suspend') {
        await superApi.post(`/super/restaurants/${hId}/suspend`, { reason: reasonInput });
        toast.success('Hotel suspended');
      } else if (actionModal.type === 'reactivate') {
        await superApi.post(`/super/restaurants/${hId}/reactivate`, { note: reasonInput });
        toast.success('Hotel reactivated');
      } else if (actionModal.type === 'pause') {
        await superApi.post(`/super/restaurants/${hId}/pause`, { reason: reasonInput });
        toast.success('Hotel paused');
      } else if (actionModal.type === 'extend-trial') {
        await superApi.post(`/super/restaurants/${hId}/extend-trial`, {
          days: Number(daysInput),
          reason: reasonInput,
        });
        toast.success(`Extended trial by ${daysInput} days`);
      } else if (actionModal.type === 'extend-due-date') {
        await superApi.post(`/super/restaurants/${hId}/extend-due-date`, {
          days: Number(daysInput),
          note: reasonInput,
        });
        toast.success(`Extended due date by ${daysInput} days`);
      } else if (actionModal.type === 'reset-password') {
        const res = await superApi.post(`/super/restaurants/${hId}/reset-admin-password`, {
          reason: reasonInput,
        });
        toast.success('Password link created');
      } else if (actionModal.type === 'delete') {
        await superApi.delete(`/super/restaurants/${hId}`, {
          data: { reason: reasonInput, confirmSlug: confirmSlugInput },
        });
        toast.success('Hotel soft-deleted with data snapshot');
        setSelectedHotel(null);
      }

      setActionModal(null);
      setReasonInput('');
      setConfirmSlugInput('');
      fetchHotels();
      if (selectedHotel?.restaurant?._id === hId && actionModal.type !== 'delete') {
        openHotelDetail(hId);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleBulkAction = async (action) => {
    if (!selectedIds.length) return;
    try {
      await superApi.post('/super/restaurants/bulk', {
        restaurantIds: selectedIds,
        action,
        days: 5,
        note: `Bulk ${action} from Super Admin`,
      });
      toast.success(`Applied ${action} to ${selectedIds.length} hotel(s)`);
      setSelectedIds([]);
      fetchHotels();
    } catch {
      toast.error('Bulk action failed');
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const pages = Math.max(1, Math.ceil(hotels.length / 20));

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <Card glow className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent border border-accent/35">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-white">Hotels &amp; Tenants</h1>
              <p className="text-xs text-zinc-400">
                Create hotels with custom login credentials, menu, staff &amp; per-user screen permissions
              </p>
            </div>
          </div>

          <Link to="/dashboard/super/hotels/new">
            <Button variant="primary" size="sm">
              <Plus className="h-4 w-4" />
              Add Hotel &amp; Credentials
            </Button>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hotel name, slug, city, or owner..."
              className="w-full h-9 rounded-xl bg-surface-2 border border-border-subtle pl-8 pr-3 text-xs text-white"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-xl bg-surface-2 border border-border-subtle px-3 text-xs font-bold text-white"
          >
            <option value="">All Statuses</option>
            <option value="TRIAL">TRIAL</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="PAST_DUE">PAST_DUE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>

          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className="h-9 rounded-xl bg-surface-2 border border-border-subtle px-3 text-xs font-bold text-white"
          >
            <option value="">All Packages</option>
            <option value="STARTER">STARTER</option>
            <option value="GROWTH">GROWTH</option>
            <option value="PRO">PRO</option>
          </select>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2">
              <Badge tone="orange">{selectedIds.length} selected</Badge>
              <Button size="sm" variant="secondary" onClick={() => handleBulkAction('SEND_REMINDER')}>
                Send Reminder
              </Button>
              <Button size="sm" variant="secondary" onClick={() => handleBulkAction('EXTEND_DUE_DATE')}>
                +5d Due
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* Hotels List */}
      <div className="space-y-3">
        {loading ? (
          <Card className="p-6 text-xs text-zinc-400">Loading hotels...</Card>
        ) : hotels.length === 0 ? (
          <Card className="p-6 text-xs text-zinc-400">
            No hotels found yet. Click <strong>Add Hotel &amp; Credentials</strong> to onboard a hotel!
          </Card>
        ) : (
          hotels.slice((Math.min(page, pages) - 1) * 20, Math.min(page, pages) * 20).map((h) => (
            <Card key={h._id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(h._id)}
                  onChange={() => toggleSelect(h._id)}
                  className="mt-1 accent-[#E8591A]"
                />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-white">{h.name}</span>
                    <Badge tone={STATUS_TONE[h.status] || 'zinc'}>{h.status}</Badge>
                    <Badge tone="orange">{h.planCode || 'GROWTH'}</Badge>
                    {Array.isArray(h.allowedScreens) && (
                      <Badge tone="zinc">{h.allowedScreens.length} screens enabled</Badge>
                    )}
                    {typeof h.dueInDays === 'number' && h.dueInDays >= 0 && h.dueInDays <= 7 && (
                      <Badge tone="amber">Due in {h.dueInDays}d</Badge>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400">
                    Slug: <code className="text-zinc-200">{h.slug}</code>
                    {h.city ? ` • ${h.city}` : ''}
                    {h.ownerContact?.email ? ` • Login: ${h.ownerContact.email}` : ''}
                    {h.ownerContact?.phone ? ` • ${h.ownerContact.phone}` : ''}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {h.branchesCount} branch(es) • {h.tablesCount} tables • {h.staffCount} staff •{' '}
                    {h.ordersLast30Days} orders (30d) • {formatCurrency(h.revenueLast30Days || 0)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="primary" onClick={() => openHotelDetail(h._id)}>
                  <Eye className="h-3.5 w-3.5" />
                  All Details &amp; Users
                </Button>

                <Link to={`/dashboard/super/hotels/${h._id}/inspect`}>
                  <Button size="sm" variant="secondary">
                    <Database className="h-3.5 w-3.5" />
                    Deep Inspector
                  </Button>
                </Link>

                {h.status === 'SUSPENDED' || h.status === 'PAST_DUE' || h.status === 'CANCELLED' ? (
                  <Button
                    size="sm"
                    variant="success"
                    onClick={() => {
                      setReasonInput('');
                      setActionModal({ type: 'reactivate', hotel: h });
                    }}
                  >
                    <PlayCircle className="h-3.5 w-3.5" />
                    Reactivate
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      setReasonInput('');
                      setActionModal({ type: 'suspend', hotel: h });
                    }}
                  >
                    <PauseCircle className="h-3.5 w-3.5" />
                    Suspend
                  </Button>
                )}
              </div>
            </Card>
          ))
        )}
        {pages > 1 && (
          <div className="flex items-center justify-center gap-3 p-3 text-xs text-zinc-300">
            <Button size="sm" disabled={page <= 1} onClick={() => setPage(Math.min(page, pages) - 1)}>Previous</Button>
            Page {Math.min(page, pages)} of {pages}
            <Button size="sm" disabled={page >= pages} onClick={() => setPage(Math.min(page, pages) + 1)}>Next</Button>
          </div>
        )}
      </div>

      {/* Multi-Step Add Hotel Wizard with Credentials, Menu & Staff */}
      <Modal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title={`Create Hotel & Login Credentials (Step ${step} of 4)`}
      >
        {createdResult ? (
          <div className="space-y-4 text-xs">
            <Badge tone="green">Hotel &amp; Credentials Provisioned</Badge>
            <div className="rounded-xl bg-surface-2 p-4 space-y-1.5">
              <p className="text-zinc-300">
                Hotel: <strong className="text-white">{createdResult.restaurant?.name}</strong>
              </p>
              <p className="text-zinc-300">
                Admin Username / Email: <strong className="text-white">{createdResult.admin?.email}</strong>
              </p>
              <p className="text-zinc-300">Send the password link to the owner.</p>
              {(createdResult.staffCredentials || []).map((sc) => (
                <p key={sc.email} className="text-zinc-300 pt-1 border-t border-border-subtle">
                  {sc.role.toUpperCase()} ({sc.name}): <strong>{sc.email}</strong> /{' '}
                  <code className="text-accent font-mono">{sc.password}</code> [{sc.allowedScreens?.join(', ')}]
                </p>
              ))}
            </div>
            <Button className="w-full" onClick={() => setWizardOpen(false)}>
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleWizardCreate} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
            {step === 1 && (
              <div className="space-y-3">
                <Input
                  label="Hotel / Restaurant Name *"
                  required
                  value={wizardForm.restaurantName}
                  onChange={(e) => setWizardForm((p) => ({ ...p, restaurantName: e.target.value }))}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="City"
                    value={wizardForm.city}
                    onChange={(e) => setWizardForm((p) => ({ ...p, city: e.target.value }))}
                  />
                  <Input
                    label="Number of Tables"
                    type="number"
                    min={1}
                    max={100}
                    value={wizardForm.tablesCount}
                    onChange={(e) => setWizardForm((p) => ({ ...p, tablesCount: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="GSTIN"
                    value={wizardForm.gstin}
                    onChange={(e) => setWizardForm((p) => ({ ...p, gstin: e.target.value }))}
                  />
                  <Input
                    label="FSSAI"
                    value={wizardForm.fssai}
                    onChange={(e) => setWizardForm((p) => ({ ...p, fssai: e.target.value }))}
                  />
                </div>
                <Input
                  label="Address"
                  value={wizardForm.address}
                  onChange={(e) => setWizardForm((p) => ({ ...p, address: e.target.value }))}
                />
              </div>
            )}

            {step === 2 && (
              <div className="space-y-3 text-xs">
                <Input
                  label="Hotel Admin / Owner Name *"
                  required
                  value={wizardForm.ownerName}
                  onChange={(e) => setWizardForm((p) => ({ ...p, ownerName: e.target.value }))}
                />
                <Input
                  label="Hotel Login Username / Email *"
                  type="email"
                  required
                  placeholder="hotel1.admin@heryxstudio.in"
                  value={wizardForm.ownerEmail}
                  onChange={(e) => setWizardForm((p) => ({ ...p, ownerEmail: e.target.value }))}
                />
                <Input
                  label="Hotel Login Password (leave blank to auto-generate)"
                  type="text"
                  placeholder="CustomPassword@123"
                  value={wizardForm.ownerPassword}
                  onChange={(e) => setWizardForm((p) => ({ ...p, ownerPassword: e.target.value }))}
                />
                <Input
                  label="Owner Phone"
                  value={wizardForm.ownerPhone}
                  onChange={(e) => setWizardForm((p) => ({ ...p, ownerPhone: e.target.value }))}
                />
              </div>
            )}

            {step === 3 && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-300 mb-1">Package / Plan</label>
                    <select
                      value={wizardForm.planCode}
                      onChange={(e) => setWizardForm((p) => ({ ...p, planCode: e.target.value }))}
                      className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
                    >
                      <option value="STARTER">Starter Package</option>
                      <option value="GROWTH">Growth Package</option>
                      <option value="PRO">Pro Package</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-300 mb-1">Starter Menu Template</label>
                    <select
                      value={wizardForm.menuTemplate}
                      onChange={(e) => setWizardForm((p) => ({ ...p, menuTemplate: e.target.value }))}
                      className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
                    >
                      <option value="CAFE">Cafe &amp; Bistro</option>
                      <option value="INDIAN">Indian Restaurant</option>
                      <option value="FAST_FOOD">Fast Food</option>
                      <option value="NONE">Empty Menu</option>
                    </select>
                  </div>
                </div>

                <div>
                  <p className="font-bold text-zinc-300 mb-1.5">Allowed Screens for This Hotel</p>
                  <div className="grid grid-cols-2 gap-1.5 bg-surface-2 p-2.5 rounded-xl">
                    {ALL_SCREENS.map((sc) => (
                      <label key={sc.key} className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={wizardForm.allowedScreens.includes(sc.key)}
                          onChange={() => toggleWizardScreen(sc.key)}
                          className="accent-[#E8591A]"
                        />
                        <span>{sc.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-surface-2 p-3 space-y-2">
                  <p className="font-bold text-white flex items-center gap-1.5">
                    <Utensils className="h-3.5 w-3.5 text-accent" />
                    Add Custom Menu Items ({initialMenuItems.length} added)
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Dish name"
                      value={draftMenuItem.name}
                      onChange={(e) => setDraftMenuItem((p) => ({ ...p, name: e.target.value }))}
                      className="flex-1 h-9 rounded-lg bg-surface-1 border border-border-subtle px-2.5 text-white"
                    />
                    <input
                      type="number"
                      placeholder="Price ₹"
                      value={draftMenuItem.price}
                      onChange={(e) => setDraftMenuItem((p) => ({ ...p, price: e.target.value }))}
                      className="w-24 h-9 rounded-lg bg-surface-1 border border-border-subtle px-2.5 text-white"
                    />
                    <Button type="button" size="sm" variant="secondary" onClick={handleAddDraftMenuItem}>
                      Add
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-3 text-xs">
                <div className="rounded-xl bg-surface-2 p-3 space-y-2">
                  <p className="font-bold text-white">Add Staff Users &amp; Screen Access ({initialStaff.length} added)</p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Staff Name (e.g. Ramesh)"
                      value={draftStaffUser.name}
                      onChange={(e) => setDraftStaffUser((p) => ({ ...p, name: e.target.value }))}
                      className="h-9 rounded-lg bg-surface-1 border border-border-subtle px-2.5 text-white"
                    />
                    <input
                      type="email"
                      placeholder="Login Email"
                      value={draftStaffUser.email}
                      onChange={(e) => setDraftStaffUser((p) => ({ ...p, email: e.target.value }))}
                      className="h-9 rounded-lg bg-surface-1 border border-border-subtle px-2.5 text-white"
                    />
                    <input
                      type="text"
                      placeholder="Password (optional)"
                      value={draftStaffUser.password}
                      onChange={(e) => setDraftStaffUser((p) => ({ ...p, password: e.target.value }))}
                      className="h-9 rounded-lg bg-surface-1 border border-border-subtle px-2.5 text-white"
                    />
                    <select
                      value={draftStaffUser.role}
                      onChange={(e) => {
                        const r = e.target.value;
                        setDraftStaffUser((p) => ({
                          ...p,
                          role: r,
                          allowedScreens: ROLE_DEFAULT_SCREENS[r] || ['waiter'],
                        }));
                      }}
                      className="h-9 rounded-lg bg-surface-1 border border-border-subtle px-2.5 text-white font-bold"
                    >
                      <option value="waiter">Waiter</option>
                      <option value="kitchen">Kitchen</option>
                      <option value="cashier">Cashier</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {['admin', 'waiter', 'kitchen', 'cashier', 'menu', 'tables', 'inventory'].map((scKey) => (
                      <label key={scKey} className="inline-flex items-center gap-1 text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftStaffUser.allowedScreens.includes(scKey)}
                          onChange={() =>
                            setDraftStaffUser((prev) => ({
                              ...prev,
                              allowedScreens: prev.allowedScreens.includes(scKey)
                                ? prev.allowedScreens.filter((x) => x !== scKey)
                                : [...prev.allowedScreens, scKey],
                            }))
                          }
                          className="accent-[#E8591A]"
                        />
                        <span>{scKey}</span>
                      </label>
                    ))}
                  </div>
                  <Button type="button" size="sm" variant="secondary" onClick={handleAddDraftStaff}>
                    + Add Staff User
                  </Button>
                </div>

                <div className="rounded-xl bg-surface-2 p-3.5 space-y-1">
                  <p className="font-bold text-white">Summary</p>
                  <p className="text-zinc-300">Hotel: {wizardForm.restaurantName} ({wizardForm.planCode})</p>
                  <p className="text-zinc-300">Admin Login: {wizardForm.ownerEmail}</p>
                  <p className="text-zinc-300">Extra Menu Items: {initialMenuItems.length} • Extra Staff: {initialStaff.length}</p>
                </div>
              </div>
            )}

            <div className="flex justify-between pt-2">
              {step > 1 ? (
                <Button type="button" variant="secondary" onClick={() => setStep((s) => s - 1)}>
                  Back
                </Button>
              ) : (
                <div />
              )}

              {step < 4 ? (
                <Button type="button" variant="primary" onClick={() => setStep((s) => s + 1)}>
                  Next
                </Button>
              ) : (
                <Button type="submit" variant="primary" loading={creating}>
                  Create Hotel &amp; Accounts
                </Button>
              )}
            </div>
          </form>
        )}
      </Modal>

      {/* Comprehensive Hotel Details Modal */}
      <Modal
        open={Boolean(selectedHotel)}
        onClose={() => setSelectedHotel(null)}
        title={`${selectedHotel?.restaurant?.name || 'Hotel'} — Complete Details`}
      >
        {selectedHotel && (
          <div className="space-y-4 text-xs max-h-[78vh] overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border-subtle">
              <div className="flex flex-wrap gap-1.5">
                {DETAIL_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDetailTab(tab)}
                    className={`px-2.5 py-1 rounded-lg font-bold capitalize cursor-pointer ${
                      detailTab === tab
                        ? 'bg-accent text-white'
                        : 'bg-surface-2 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <Link to={`/dashboard/super/hotels/${selectedHotel.restaurant._id}/inspect`}>
                <Button size="sm" variant="secondary">
                  <Database className="h-3.5 w-3.5" />
                  Deep Inspector
                </Button>
              </Link>
            </div>

            {detailTab === 'overview' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-surface-2 p-3">
                    <span className="text-zinc-400 block">Total Collected</span>
                    <strong className="text-emerald-400 text-sm">
                      {formatCurrency(selectedHotel.financials?.totalCollected || 0)}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-surface-2 p-3">
                    <span className="text-zinc-400 block">Orders (Today / Total)</span>
                    <strong className="text-white text-sm">
                      {selectedHotel.financials?.todayOrders || 0} / {selectedHotel.financials?.totalOrders || 0}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-surface-2 p-3">
                    <span className="text-zinc-400 block">Tables / Menu</span>
                    <strong className="text-white text-sm">
                      {selectedHotel.usage?.tables || 0} / {selectedHotel.usage?.menuItems || 0}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-surface-2 p-3">
                    <span className="text-zinc-400 block">Staff / Customers</span>
                    <strong className="text-white text-sm">
                      {selectedHotel.usage?.staff || 0} / {selectedHotel.usage?.customers || 0}
                    </strong>
                  </div>
                </div>

                <div className="rounded-xl bg-surface-2 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <span className="text-zinc-400">Status: </span>
                    <Badge tone={STATUS_TONE[selectedHotel.restaurant.status] || 'zinc'}>
                      {selectedHotel.restaurant.status}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-zinc-400">Package: </span>
                    <strong className="text-accent">{selectedHotel.restaurant.planCode || 'GROWTH'}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-400">Slug: </span>
                    <code className="text-white">{selectedHotel.restaurant.slug}</code>
                  </div>
                  <div>
                    <span className="text-zinc-400">Owner Email: </span>
                    <strong className="text-white">{selectedHotel.restaurant.ownerContact?.email || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-400">Owner Phone: </span>
                    <strong className="text-white">{selectedHotel.restaurant.ownerContact?.phone || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-400">City: </span>
                    <strong className="text-white">{selectedHotel.restaurant.city || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-zinc-400">GSTIN / FSSAI: </span>
                    <strong className="text-white">
                      {selectedHotel.restaurant.gstin || '—'} / {selectedHotel.restaurant.fssai || '—'}
                    </strong>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-zinc-400">Address: </span>
                    <strong className="text-white">{selectedHotel.restaurant.address || '—'}</strong>
                  </div>
                </div>
              </div>
            )}

            {detailTab === 'users & screens' && (
              <div className="space-y-4">
                {/* Create User with Credentials & Screen Permissions */}
                <form onSubmit={handleCreateHotelUser} className="rounded-xl bg-surface-2 p-3.5 space-y-3">
                  <p className="font-bold text-white flex items-center gap-1.5">
                    <UserPlus className="h-3.5 w-3.5 text-accent" />
                    Generate Login Username / Email, Password &amp; Screen Access
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      label="User Name *"
                      required
                      value={newHotelUser.name}
                      onChange={(e) => setNewHotelUser((p) => ({ ...p, name: e.target.value }))}
                    />
                    <Input
                      label="Login Email / Username *"
                      type="email"
                      required
                      value={newHotelUser.email}
                      onChange={(e) => setNewHotelUser((p) => ({ ...p, email: e.target.value }))}
                    />
                    <Input
                      label="Password (leave blank to auto-generate)"
                      type="text"
                      value={newHotelUser.password}
                      onChange={(e) => setNewHotelUser((p) => ({ ...p, password: e.target.value }))}
                    />
                    <div>
                      <label className="block font-bold text-zinc-300 mb-1">Role</label>
                      <select
                        value={newHotelUser.role}
                        onChange={(e) => {
                          const r = e.target.value;
                          setNewHotelUser((p) => ({
                            ...p,
                            role: r,
                            allowedScreens: ROLE_DEFAULT_SCREENS[r] || ['waiter'],
                          }));
                        }}
                        className="w-full h-10 rounded-xl bg-surface-1 border border-border-subtle px-3 font-bold text-white"
                      >
                        <option value="admin">admin</option>
                        <option value="waiter">waiter</option>
                        <option value="kitchen">kitchen</option>
                        <option value="cashier">cashier</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <p className="font-bold text-zinc-300 mb-1">Select Screens This User Can Access:</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {ALL_SCREENS.map((sc) => (
                        <label key={sc.key} className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newHotelUser.allowedScreens.includes(sc.key)}
                            onChange={() =>
                              setNewHotelUser((prev) => ({
                                ...prev,
                                allowedScreens: prev.allowedScreens.includes(sc.key)
                                  ? prev.allowedScreens.filter((x) => x !== sc.key)
                                  : [...prev.allowedScreens, sc.key],
                              }))
                            }
                            className="accent-[#E8591A]"
                          />
                          <span>{sc.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" variant="primary" loading={addingHotelUser}>
                      Create Hotel User &amp; Permissions
                    </Button>
                  </div>
                </form>

                {/* Existing Users & Per-User Screen Permission Editor */}
                <div className="space-y-2">
                  <p className="font-bold text-white flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-accent" />
                    Hotel Users &amp; Screen Permissions ({selectedHotel.staff?.length || 0})
                  </p>
                  {(selectedHotel.staff || []).map((st) => {
                    const isEditing = editingUserId === st._id;
                    const activeScreens = Array.isArray(st.allowedScreens)
                      ? st.allowedScreens
                      : ROLE_DEFAULT_SCREENS[st.role] || [];
                    return (
                      <div key={st._id} className="rounded-xl bg-surface-2 p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-white">
                              {st.name} <span className="text-zinc-400 font-normal">({st.email})</span>
                            </p>
                            <p className="text-[11px] text-zinc-400">
                              Screens: <strong className="text-accent">{activeScreens.join(', ') || 'None'}</strong>
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge tone="orange">{st.role}</Badge>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingUserId(null);
                                } else {
                                  setEditingUserId(st._id);
                                  setUserScreenDraft([...activeScreens]);
                                }
                              }}
                            >
                              {isEditing ? 'Cancel' : 'Edit Screens'}
                            </Button>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="pt-2 border-t border-border-subtle space-y-2.5">
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                              {ALL_SCREENS.map((sc) => (
                                <label key={sc.key} className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={userScreenDraft.includes(sc.key)}
                                    onChange={() =>
                                      setUserScreenDraft((prev) =>
                                        prev.includes(sc.key)
                                          ? prev.filter((x) => x !== sc.key)
                                          : [...prev, sc.key]
                                      )
                                    }
                                    className="accent-[#E8591A]"
                                  />
                                  <span>{sc.label}</span>
                                </label>
                              ))}
                            </div>
                            <div className="flex justify-end">
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => handleSaveUserScreenPermissions(st._id)}
                              >
                                <Save className="h-3.5 w-3.5" />
                                Save User Screens
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {detailTab === 'branches & tables' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <p className="font-bold text-white">Branches ({selectedHotel.branches?.length || 0})</p>
                  {(selectedHotel.branches || []).map((b) => (
                    <div key={b._id} className="rounded-xl bg-surface-2 p-3 flex flex-wrap justify-between gap-2">
                      <div>
                        <p className="font-bold text-white">{b.name} <code className="text-zinc-400">({b.slug})</code></p>
                        <p className="text-zinc-400">{b.address || 'No address'}</p>
                      </div>
                      <Badge tone={b.isActive ? 'green' : 'red'}>{b.isActive ? 'Active' : 'Inactive'}</Badge>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <p className="font-bold text-white">Tables ({selectedHotel.tables?.length || 0})</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(selectedHotel.tables || []).map((t) => (
                      <div key={t._id} className="rounded-xl bg-surface-2 p-2.5 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-white">{t.name}</p>
                          <p className="text-[11px] text-zinc-400">{t.section || 'Main'} • {t.seats} seats</p>
                        </div>
                        <Badge tone={t.status === 'EMPTY' ? 'zinc' : 'amber'}>{t.status || 'EMPTY'}</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {detailTab === 'menu' && (
              <div className="space-y-2.5">
                <p className="font-bold text-white">
                  Categories ({selectedHotel.categories?.length || 0}) • Menu Items ({selectedHotel.menuItems?.length || 0})
                </p>
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {(selectedHotel.menuItems || []).length === 0 ? (
                    <p className="text-zinc-400">No menu items added yet.</p>
                  ) : (
                    (selectedHotel.menuItems || []).map((item) => (
                      <div key={item._id} className="rounded-xl bg-surface-2 px-3 py-2 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-white">{item.name?.en}</p>
                          <p className="text-[11px] text-zinc-400">
                            {item.categoryId?.name?.en || 'General'} • {item.isVeg ? 'Veg' : 'Non-Veg'}
                          </p>
                        </div>
                        <strong className="text-accent">{formatCurrency(item.price)}</strong>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {detailTab === 'orders & payments' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-surface-2 p-2.5">
                    Gross Orders: <strong className="text-white block">{formatCurrency(selectedHotel.financials?.grossOrderValue || 0)}</strong>
                  </div>
                  <div className="rounded-xl bg-surface-2 p-2.5">
                    Collected: <strong className="text-emerald-400 block">{formatCurrency(selectedHotel.financials?.totalCollected || 0)}</strong>
                  </div>
                  <div className="rounded-xl bg-surface-2 p-2.5">
                    Tips: <strong className="text-amber-300 block">{formatCurrency(selectedHotel.financials?.totalTips || 0)}</strong>
                  </div>
                </div>

                {(selectedHotel.recentOrders || []).map((o) => (
                  <div key={o._id} className="rounded-xl bg-surface-2 px-3 py-2 flex justify-between">
                    <span className="font-mono font-bold text-white">{o.orderNo}</span>
                    <div className="flex items-center gap-2">
                      <strong className="text-white">{formatCurrency(o.total)}</strong>
                      <Badge tone={o.status === 'PAID' || o.status === 'SERVED' ? 'green' : 'amber'}>{o.status}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {detailTab === 'subscription & limits' && (
              <form onSubmit={handleSaveHotelConfig} className="space-y-3.5 rounded-xl bg-surface-2 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p>Plan: <strong>{selectedHotel.restaurant.planCode}</strong></p>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setReasonInput('');
                        setDaysInput(7);
                        setActionModal({ type: 'extend-trial', hotel: selectedHotel.restaurant });
                      }}
                    >
                      Extend Trial
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setReasonInput('');
                        setDaysInput(5);
                        setActionModal({ type: 'extend-due-date', hotel: selectedHotel.restaurant });
                      }}
                    >
                      Extend Due Date
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border-subtle">
                  <Input
                    label="Hotel Name"
                    value={editConfig.name}
                    onChange={(e) => setEditConfig((p) => ({ ...p, name: e.target.value }))}
                  />
                  <div>
                    <label className="block font-bold text-zinc-300 mb-1">Package / Plan</label>
                    <select
                      value={editConfig.planCode}
                      onChange={(e) => setEditConfig((p) => ({ ...p, planCode: e.target.value }))}
                      className="w-full h-10 rounded-xl bg-surface-1 border border-border-subtle px-3 font-bold text-white"
                    >
                      <option value="STARTER">STARTER</option>
                      <option value="GROWTH">GROWTH</option>
                      <option value="PRO">PRO</option>
                    </select>
                  </div>
                  <Input
                    label="Max Branches"
                    type="number"
                    value={editConfig.maxBranches}
                    onChange={(e) => setEditConfig((p) => ({ ...p, maxBranches: e.target.value }))}
                  />
                  <Input
                    label="Max Tables"
                    type="number"
                    value={editConfig.maxTables}
                    onChange={(e) => setEditConfig((p) => ({ ...p, maxTables: e.target.value }))}
                  />
                </div>

                <div>
                  <p className="font-bold text-zinc-300 mb-1.5">Hotel Screen Permissions</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {ALL_SCREENS.map((sc) => (
                      <label key={sc.key} className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editConfig.allowedScreens.includes(sc.key)}
                          onChange={() =>
                            setEditConfig((prev) => ({
                              ...prev,
                              allowedScreens: prev.allowedScreens.includes(sc.key)
                                ? prev.allowedScreens.filter((x) => x !== sc.key)
                                : [...prev.allowedScreens, sc.key],
                            }))
                          }
                          className="accent-[#E8591A]"
                        />
                        <span>{sc.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" size="sm" variant="primary" loading={savingConfig}>
                    <Save className="h-3.5 w-3.5" />
                    Save Hotel &amp; Screen Permissions
                  </Button>
                </div>
              </form>
            )}

            {detailTab === 'activity' && (
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {(selectedHotel.recentAudits || []).map((a) => (
                  <div key={a._id} className="rounded-xl bg-surface-2 px-3 py-2 flex justify-between gap-2">
                    <div>
                      <p className="font-bold text-accent">{a.action}</p>
                      <p className="text-zinc-300">{a.note}</p>
                    </div>
                    <span className="text-[11px] text-zinc-400 shrink-0">
                      {new Date(a.timestamp || a.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {detailTab === 'danger' && (
              <div className="space-y-2.5 rounded-xl bg-red-500/10 border border-red-500/30 p-3.5">
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setReasonInput('');
                      setActionModal({ type: 'reset-password', hotel: selectedHotel.restaurant });
                    }}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Reset Admin Password
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      await superApi.post(
                        `/super/restaurants/${selectedHotel.restaurant._id}/resend-welcome`
                      );
                      toast.success('Welcome email resent');
                    }}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Resend Welcome
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      setReasonInput('');
                      setConfirmSlugInput('');
                      setActionModal({ type: 'delete', hotel: selectedHotel.restaurant });
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Soft Delete Hotel
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Reason Required Lifecycle Modal */}
      <Modal
        open={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        title={`Confirm ${actionModal?.type || 'Action'} — ${actionModal?.hotel?.name || ''}`}
      >
        <form onSubmit={handleExecuteLifecycleAction} className="space-y-3.5">
          {(actionModal?.type === 'extend-trial' || actionModal?.type === 'extend-due-date') && (
            <Input
              label="Number of Days *"
              type="number"
              min={1}
              max={90}
              required
              value={daysInput}
              onChange={(e) => setDaysInput(e.target.value)}
            />
          )}

          {actionModal?.type === 'delete' && (
            <Input
              label={`Type hotel slug "${actionModal.hotel.slug}" to confirm *`}
              required
              value={confirmSlugInput}
              onChange={(e) => setConfirmSlugInput(e.target.value)}
            />
          )}

          <Input
            label="Audit Reason / Note (Required) *"
            required
            value={reasonInput}
            onChange={(e) => setReasonInput(e.target.value)}
            placeholder="e.g. Payment pending past grace window"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setActionModal(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submittingAction}>
              Confirm Action
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
