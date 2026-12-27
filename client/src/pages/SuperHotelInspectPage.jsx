import HotelSummary from '../components/common/HotelSummary';
import { CancelHotel } from '../components/common/SuperMore';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  Download,
  ShieldAlert,
  Search,
  Plus,
  Edit3,
  Trash2,
  Save,
  Upload,
  UserPlus,
  Utensils,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { superApi } from '../store/useSuperAuthStore';
import { Button, Card, Badge, Input, Modal } from '../components/ui';
import { formatCurrency } from '../utils/formatters';
import { ALL_SCREENS, ROLE_DEFAULT_SCREENS } from '../utils/screenPermissions';

const BACKEND_ORIGIN = (import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000').replace(/\/$/, '');
const resolveImg = (url) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  return `${BACKEND_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
};

const TAB_LABELS = { overview: 'Profile & access', menu: 'Menu', staff: 'Staff', tables: 'Tables', analytics: 'Sales', errors: 'Problems' };

const TABS = [
  'overview',
  'menu',
  'staff',
  'tables',
  'orders',
  'payments',
  'feedback',
  'analytics',
  'errors',
];

const SPICE_LABELS = ['No Spice (0)', 'Mild (1)', 'Medium (2)', 'Spicy / Fiery (3)'];
const SWEET_LABELS = ['Not Sweet (0)', 'Light Sweet (1)', 'Medium Sweet (2)', 'Rich Sweet (3)'];

export default function SuperHotelInspectPage() {
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState('overview');
  const [planCodes, setPlanCodes] = useState([]);
  useEffect(() => {
    superApi.get('/super/plans').then((r) => setPlanCodes((r.data.data.plans || []).map((p) => p.code))).catch(() => {});
  }, []);
  const [hotelDetail, setHotelDetail] = useState(null);
  const [overview, setOverview] = useState(null);
  const [rows, setRows] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);
  const [search, setSearch] = useState('');

  // Editable Hotel Profile & Screen Permissions
  const [profileForm, setProfileForm] = useState({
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
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Menu Add/Edit Modal
  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [dishForm, setDishForm] = useState({
    name: '',
    categoryName: 'Chef Specials',
    station: 'KITCHEN',
    price: '',
    image: '',
    description: '',
    ingredientsText: '',
    spiceLevel: 1,
    sweetLevel: 0,
    calories: '',
    servingSize: '',
    chefNote: '',
    prepTimeMin: 15,
    isVeg: true,
    isJain: false,
    isVegan: false,
    isBestseller: false,
    isAvailable: true,
  });

  // Staff Add/Edit Modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'waiter',
    isActive: true,
    allowedScreens: ['waiter'],
  });

  // Table Add/Edit Modal
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState(null);
  const [tableForm, setTableForm] = useState({
    name: '',
    seats: 4,
    section: 'Main Hall',
    shape: 'SQUARE',
  });

  // Impersonation & PII modals
  const [impModalOpen, setImpModalOpen] = useState(false);
  const [impReason, setImpReason] = useState('');
  const [impMinutes, setImpMinutes] = useState(15);
  const [revealModalOpen, setRevealModalOpen] = useState(false);
  const [revealReason, setRevealReason] = useState('');
  const [revealedCustomers, setRevealedCustomers] = useState(null);

  const loadHotelFullDetail = useCallback(async () => {
    if (!id) return;
    try {
      const res = await superApi.get(`/super/restaurants/${id}`);
      const d = res.data.data;
      setHotelDetail(d);
      const r = d.restaurant;
      setProfileForm({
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
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load hotel details');
    }
  }, [id]);

  const loadTabData = useCallback(async () => {
    if (!id) return;
    try {
      if (activeTab === 'overview') {
        const res = await superApi.get(`/super/restaurants/${id}/data/overview`);
        setOverview(res.data.data.overview);
      } else if (activeTab === 'analytics') {
        const res = await superApi.get(`/super/restaurants/${id}/data/analytics`);
        setAnalytics(res.data.data.analytics);
      } else if (activeTab === 'errors') {
        const res = await superApi.get(`/super/restaurants/${id}/data/diagnostics`);
        setDiagnostics(res.data.data);
      } else {
        const q = new URLSearchParams({ section: activeTab, limit: '100' });
        if (search.trim()) q.set('search', search.trim());
        const res = await superApi.get(`/super/restaurants/${id}/data/browse?${q.toString()}`);
        setRows(res.data.data.rows || []);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to inspect data');
    }
  }, [id, activeTab, search]);

  useEffect(() => {
    loadHotelFullDetail();
  }, [loadHotelFullDetail]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await superApi.patch(`/super/restaurants/${id}`, {
        name: profileForm.name,
        city: profileForm.city,
        address: profileForm.address,
        gstin: profileForm.gstin,
        fssai: profileForm.fssai,
        planCode: profileForm.planCode,
        notes: profileForm.notes,
        allowedScreens: profileForm.allowedScreens,
        limits: {
          maxBranches: Number(profileForm.maxBranches),
          maxTables: Number(profileForm.maxTables),
          maxStaff: Number(profileForm.maxStaff),
          maxMenuItems: Number(profileForm.maxMenuItems),
        },
        note: 'Updated hotel details & screen access from Inspector',
      });
      toast.success('Hotel details & screen permissions updated');
      loadHotelFullDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    } finally {
      setSavingProfile(false);
    }
  };

  // Menu CRUD handlers
  const openCreateDish = () => {
    setEditingDish(null);
    setDishForm({
      name: '',
      categoryName: 'Chef Specials',
      station: 'KITCHEN',
      price: '',
      image: '',
      description: '',
      ingredientsText: '',
      spiceLevel: 1,
      sweetLevel: 0,
      calories: '',
      servingSize: '',
      chefNote: '',
      prepTimeMin: 15,
      isVeg: true,
      isJain: false,
      isVegan: false,
      isBestseller: false,
      isAvailable: true,
    });
    setDishModalOpen(true);
  };

  const openEditDish = (item) => {
    setEditingDish(item);
    setDishForm({
      name: item.name?.en || '',
      categoryName: item.categoryId?.name?.en || 'Chef Specials',
      station: 'KITCHEN',
      price: item.price ?? 0,
      image: item.image || '',
      description: item.description?.en || '',
      ingredientsText: (item.ingredientsList || []).join(', '),
      spiceLevel: item.spiceLevel ?? 0,
      sweetLevel: item.sweetLevel ?? 0,
      calories: item.calories || '',
      servingSize: item.servingSize || '',
      chefNote: item.chefNote || '',
      prepTimeMin: item.prepTimeMin || 12,
      isVeg: item.isVeg !== false,
      isJain: Boolean(item.isJain),
      isVegan: Boolean(item.isVegan),
      isBestseller: Boolean(item.isBestseller),
      isAvailable: item.isAvailable !== false,
    });
    setDishModalOpen(true);
  };

  const handleUploadDishImg = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await superApi.post('/super/upload-image', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDishForm((p) => ({ ...p, image: res.data.data.url }));
      toast.success('Photo uploaded');
    } catch {
      toast.error('Photo upload failed');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveDish = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...dishForm,
        price: Number(dishForm.price),
        spiceLevel: Number(dishForm.spiceLevel || 0),
        sweetLevel: Number(dishForm.sweetLevel || 0),
        calories: Number(dishForm.calories || 0),
        prepTimeMin: Number(dishForm.prepTimeMin || 12),
        ingredientsList: dishForm.ingredientsText
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      };
      if (editingDish) {
        await superApi.patch(`/super/restaurants/${id}/menu-items/${editingDish._id}`, payload);
        toast.success('Dish updated');
      } else {
        await superApi.post(`/super/restaurants/${id}/menu-items`, payload);
        toast.success('Dish added to hotel menu');
      }
      setDishModalOpen(false);
      loadTabData();
      loadHotelFullDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save dish');
    }
  };

  const handleDeleteDish = async (itemId) => {
    if (!window.confirm('Delete this dish from the hotel menu?')) return;
    try {
      await superApi.delete(`/super/restaurants/${id}/menu-items/${itemId}`);
      toast.success('Dish deleted');
      loadTabData();
      loadHotelFullDetail();
    } catch {
      toast.error('Failed to delete dish');
    }
  };

  // Staff CRUD handlers
  const openCreateStaffModal = () => {
    setEditingStaff(null);
    setStaffForm({
      name: '',
      email: '',
      phone: '',
      password: '',
      role: 'waiter',
      isActive: true,
      allowedScreens: ['waiter'],
    });
    setStaffModalOpen(true);
  };

  const openEditStaffModal = (st) => {
    setEditingStaff(st);
    setStaffForm({
      name: st.name || '',
      email: st.email || '',
      phone: st.phone || '',
      password: '',
      role: st.role || 'waiter',
      isActive: st.isActive !== false,
      allowedScreens: Array.isArray(st.allowedScreens) && st.allowedScreens.length > 0
        ? st.allowedScreens
        : ROLE_DEFAULT_SCREENS[st.role] || [],
    });
    setStaffModalOpen(true);
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    try {
      if (editingStaff) {
        await superApi.patch(`/super/restaurants/${id}/users/${editingStaff._id}/permissions`, {
          name: staffForm.name,
          email: staffForm.email,
          phone: staffForm.phone,
          role: staffForm.role,
          isActive: staffForm.isActive,
          allowedScreens: staffForm.allowedScreens,
          ...(staffForm.password.trim() ? { newPassword: staffForm.password.trim() } : {}),
        });
        toast.success('User credentials & permissions updated');
      } else {
        const res = await superApi.post(`/super/restaurants/${id}/users`, {
          name: staffForm.name,
          email: staffForm.email,
          phone: staffForm.phone,
          password: staffForm.password,
          role: staffForm.role,
          allowedScreens: staffForm.allowedScreens,
        });
        const created = res.data.data.user;
        toast.success(`Created ${created.email} | Password: ${created.password}`, { duration: 10000 });
      }
      setStaffModalOpen(false);
      loadTabData();
      loadHotelFullDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save user');
    }
  };

  const handleDeleteStaff = async (userId, email) => {
    if (!window.confirm(`Delete user "${email}" permanently?`)) return;
    try {
      await superApi.delete(`/super/restaurants/${id}/users/${userId}`);
      toast.success('User deleted');
      loadTabData();
      loadHotelFullDetail();
    } catch {
      toast.error('Failed to delete user');
    }
  };

  // Table CRUD handlers
  const openCreateTable = () => {
    setEditingTable(null);
    setTableForm({ name: '', seats: 4, section: 'Main Hall', shape: 'SQUARE' });
    setTableModalOpen(true);
  };

  const openEditTable = (t) => {
    setEditingTable(t);
    setTableForm({
      name: t.name || '',
      seats: t.seats || 4,
      section: t.section || 'Main Hall',
      shape: t.shape || 'SQUARE',
    });
    setTableModalOpen(true);
  };

  const handleSaveTable = async (e) => {
    e.preventDefault();
    try {
      if (editingTable) {
        await superApi.patch(`/super/restaurants/${id}/tables/${editingTable._id}`, tableForm);
        toast.success('Table updated');
      } else {
        await superApi.post(`/super/restaurants/${id}/tables`, tableForm);
        toast.success('Table created');
      }
      setTableModalOpen(false);
      loadTabData();
      loadHotelFullDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save table');
    }
  };

  const handleDeleteTable = async (tableId) => {
    if (!window.confirm('Delete this table?')) return;
    try {
      await superApi.delete(`/super/restaurants/${id}/tables/${tableId}`);
      toast.success('Table deleted');
      loadTabData();
      loadHotelFullDetail();
    } catch {
      toast.error('Failed to delete table');
    }
  };

  const handleStartImpersonation = async (e) => {
    e.preventDefault();
    try {
      const res = await superApi.post(`/super/restaurants/${id}/impersonate`, {
        reason: impReason,
        minutes: Number(impMinutes),
      });
      const data = res.data.data;
      const expiresAt = new Date(Date.now() + data.expiresInMinutes * 60 * 1000).toISOString();
      localStorage.setItem('aw_impersonation_token', data.impersonationToken);
      localStorage.setItem(
        'aw_impersonation_meta',
        JSON.stringify({ hotelName: data.restaurant.name, expiresAt, reason: impReason })
      );
      window.dispatchEvent(new Event('impersonation:changed'));
      setImpModalOpen(false);
      setImpReason('');
      toast.success('Read-only support session started');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not start support view');
    }
  };

  const handleRevealPii = async (e) => {
    e.preventDefault();
    try {
      const res = await superApi.post(`/super/restaurants/${id}/data/reveal-pii`, {
        reason: revealReason,
      });
      setRevealedCustomers(res.data.data.customers || []);
      setRevealModalOpen(false);
      setRevealReason('');
      toast.success('Customer contact details revealed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Reveal denied');
    }
  };

  const handleExportCsv = () => {
    const csvRows = [
      JSON.stringify(rows[0] ? Object.keys(rows[0]) : ['id']),
      ...rows.map((r) => JSON.stringify(Object.values(r).map((v) => (typeof v === 'object' ? JSON.stringify(v) : v)))),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inspect-${activeTab}-${id}.csv`;
    a.click();
  };

  return (
    <div className="space-y-5 pb-10">
      <Card glow className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/dashboard/super/hotels">
            <Button size="sm" variant="secondary">
              <ArrowLeft className="h-4 w-4" />
              Hotels
            </Button>
          </Link>
          <div>
            <Badge tone="orange">Full Hotel Inspector &amp; Editor</Badge>
            <h1 className="text-lg font-extrabold text-white mt-1">
              {hotelDetail?.restaurant?.name || 'Hotel Workspace'}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setRevealModalOpen(true)}>
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
            Reveal PII
          </Button>
          <Button size="sm" variant="secondary" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export View CSV
          </Button>
          <Button size="sm" variant="primary" onClick={() => setImpModalOpen(true)}>
            <Eye className="h-3.5 w-3.5" />
            View as Hotel
          </Button>
        </div>
      </Card>

      <HotelSummary id={id} detail={hotelDetail} reload={loadHotelFullDetail} />

      <div className="sticky top-0 z-20 flex gap-1.5 overflow-x-auto bg-zinc-950 py-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setActiveTab(t)}
            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold capitalize cursor-pointer ${
              activeTab === t
                ? 'bg-accent text-white'
                : 'bg-surface-2 text-zinc-400 hover:text-white'
            }`}
          >
            {TAB_LABELS[t] || t}
          </button>
        ))}
      </div>

      {/* OVERVIEW + FULL HOTEL PROFILE & SCREEN PERMISSION EDITOR */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {overview && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <Card className="p-4">Orders Today: <strong className="text-white text-lg block">{overview.ordersToday}</strong></Card>
              <Card className="p-4">Orders This Month: <strong className="text-white text-lg block">{overview.ordersThisMonth}</strong></Card>
              <Card className="p-4">Revenue This Month: <strong className="text-emerald-400 text-lg block">{formatCurrency(overview.revenueThisMonth)}</strong></Card>
              <Card className="p-4">Tables / Staff / Dishes: <strong className="text-white text-lg block">{hotelDetail?.usage?.tables ?? 0} / {overview.staffCount} / {overview.menuItemsCount}</strong></Card>
            </div>
          )}

          <Card className="p-6 space-y-4 text-xs">
            <h2 className="text-base font-extrabold text-white">Edit Hotel Profile, Package &amp; Screen Access</h2>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <Input
                  label="Hotel Name"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))}
                />
                <Input
                  label="City"
                  value={profileForm.city}
                  onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))}
                />
                <div>
                  <label className="block font-bold text-zinc-300 mb-1">Package</label>
                  <select
                    value={profileForm.planCode}
                    onChange={(e) => setProfileForm((p) => ({ ...p, planCode: e.target.value }))}
                    className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
                  >
                    {[...new Set([profileForm.planCode, ...planCodes])].filter(Boolean).map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <Input
                  label="GSTIN"
                  value={profileForm.gstin}
                  onChange={(e) => setProfileForm((p) => ({ ...p, gstin: e.target.value }))}
                />
                <Input
                  label="FSSAI"
                  value={profileForm.fssai}
                  onChange={(e) => setProfileForm((p) => ({ ...p, fssai: e.target.value }))}
                />
                <Input
                  label="Address"
                  value={profileForm.address}
                  onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
                />
              </div>

              <div className="space-y-2">
                <p className="font-bold text-zinc-300">Allowed Screens for This Hotel</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-surface-2 p-3">
                  {ALL_SCREENS.map((sc) => (
                    <label key={sc.key} className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={profileForm.allowedScreens.includes(sc.key)}
                        onChange={() =>
                          setProfileForm((prev) => ({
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
                <Button type="submit" variant="primary" loading={savingProfile}>
                  <Save className="h-3.5 w-3.5" />
                  Save Hotel Changes
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* MENU ITEMS MANAGER (ADD, EDIT, DELETE WITH PHOTO, INGREDIENTS, SPICE & SWEET LEVEL) */}
      {activeTab === 'menu' && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes..."
                className="w-full h-9 rounded-xl bg-surface-2 border border-border-subtle pl-8 pr-3 text-white"
              />
            </div>
            <Button size="sm" variant="primary" onClick={openCreateDish}>
              <Plus className="h-3.5 w-3.5" />
              Add Dish to Menu
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rows.length === 0 ? (
              <p className="text-zinc-400">No dishes in this hotel yet. Click Add Dish to Menu.</p>
            ) : (
              rows.map((item) => (
                <div key={item._id} className="rounded-2xl bg-surface-2 border border-border-subtle p-3.5 flex justify-between gap-3">
                  <div className="flex gap-3 min-w-0">
                    {item.image ? (
                      <img src={resolveImg(item.image)} alt={item.name?.en} className="h-16 w-16 rounded-xl object-cover shrink-0" />
                    ) : (
                      <div className="h-16 w-16 rounded-xl bg-surface-1 flex items-center justify-center text-zinc-500 shrink-0">
                        <Utensils className="h-5 w-5" />
                      </div>
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-white text-sm">{item.name?.en}</span>
                        <Badge tone={item.isVeg ? 'green' : 'red'}>{item.isVeg ? 'Veg' : 'Non-Veg'}</Badge>
                        {item.isJain && <Badge tone="green">Jain</Badge>}
                        {item.isBestseller && <Badge tone="orange">Bestseller</Badge>}
                      </div>
                      <p className="text-accent font-extrabold">{formatCurrency(item.price)}</p>
                      {item.description?.en && (
                        <p className="text-zinc-400 line-clamp-1">{item.description.en}</p>
                      )}
                      <p className="text-[11px] text-zinc-400">
                        Spice: {item.spiceLevel ?? 0}/3 • Sweet: {item.sweetLevel ?? 0}/3
                        {item.calories ? ` • ${item.calories} kcal` : ''}
                      </p>
                      {(item.ingredientsList || []).length > 0 && (
                        <p className="text-[11px] text-zinc-300 truncate">
                          Ingredients: {item.ingredientsList.join(', ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => openEditDish(item)}>
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => handleDeleteDish(item._id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* STAFF & USER CREDENTIALS MANAGER */}
      {activeTab === 'staff' && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-white">Hotel Users, Login IDs, Passwords &amp; Screen Permissions</h2>
              <p className="text-zinc-400">Add, edit username/password, change screens, or delete any account for this hotel</p>
            </div>
            <Button size="sm" variant="primary" onClick={openCreateStaffModal}>
              <UserPlus className="h-3.5 w-3.5" />
              Add User / Staff Account
            </Button>
          </div>

          <div className="space-y-2.5">
            {rows.map((st) => (
              <div key={st._id} className="rounded-xl bg-surface-2 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white text-sm">{st.name}</span>
                    <Badge tone="orange">{st.role}</Badge>
                    <Badge tone={st.isActive ? 'green' : 'red'}>{st.isActive ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <p className="text-zinc-300">
                    Login Email / ID: <code className="text-accent">{st.email}</code>
                    {st.phone ? ` • ${st.phone}` : ''}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Allowed Screens:{' '}
                    <strong className="text-zinc-200">
                      {(Array.isArray(st.allowedScreens) ? st.allowedScreens : ROLE_DEFAULT_SCREENS[st.role] || []).join(', ')}
                    </strong>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => openEditStaffModal(st)}>
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit ID / Password / Screens
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => handleDeleteStaff(st._id, st.email)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* TABLES MANAGER */}
      {activeTab === 'tables' && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-white">Hotel Tables ({rows.length})</h2>
            <Button size="sm" variant="primary" onClick={openCreateTable}>
              <Plus className="h-3.5 w-3.5" />
              Add Table
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {rows.map((t) => (
              <div key={t._id} className="rounded-xl bg-surface-2 p-3.5 flex items-center justify-between">
                <div>
                  <p className="font-bold text-white text-sm">{t.name}</p>
                  <p className="text-zinc-400">{t.section || 'Main Hall'} • {t.seats} seats • {t.status}</p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => openEditTable(t)}>
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => handleDeleteTable(t._id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {activeTab === 'analytics' && analytics && (
        <Card className="p-5 space-y-2 text-xs">
          <p className="font-bold text-white">Top Menu Items</p>
          {(analytics.topItems || []).map((item) => (
            <div key={item._id} className="flex justify-between rounded-xl bg-surface-2 px-3 py-2">
              <span>{item._id} ({item.qty} sold)</span>
              <strong className="text-accent">{formatCurrency(item.revenue)}</strong>
            </div>
          ))}
        </Card>
      )}

      {activeTab === 'errors' && diagnostics && (
        <Card className="p-5 space-y-2 text-xs">
          <p className="font-bold text-white">Last 24h Errors ({diagnostics.recentErrors?.length || 0})</p>
          {(diagnostics.recentErrors || []).map((err) => (
            <div key={err._id} className="rounded-xl bg-red-500/10 border border-red-500/30 p-3">
              <p className="font-bold text-red-300">{err.source} • {err.message}</p>
            </div>
          ))}
        </Card>
      )}

      {!['overview', 'menu', 'staff', 'tables', 'analytics', 'errors'].includes(activeTab) && (
        <Card className="p-5 space-y-3">
          {revealedCustomers && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 space-y-1 text-xs">
              <p className="font-bold text-amber-300">Unmasked Customer PII (Logged)</p>
              {revealedCustomers.map((c) => (
                <p key={c._id}>{c.name} — {c.phone} — {c.email}</p>
              ))}
            </div>
          )}

          <div className="space-y-2 text-xs">
            {rows.length === 0 ? (
              <p className="text-zinc-400">No records in {activeTab}.</p>
            ) : (
              rows.map((r, idx) => (
                <div key={r._id || idx} className="rounded-xl bg-surface-2 p-3 font-mono text-[11px] text-zinc-200 overflow-x-auto">
                  {JSON.stringify(r)}
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* Dish Add/Edit Modal */}
      <Modal
        open={dishModalOpen}
        onClose={() => setDishModalOpen(false)}
        title={editingDish ? `Edit Dish — ${editingDish.name?.en}` : 'Add New Dish to Menu'}
      >
        <form onSubmit={handleSaveDish} className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Dish Name *"
              required
              value={dishForm.name}
              onChange={(e) => setDishForm((p) => ({ ...p, name: e.target.value }))}
            />
            <Input
              label="Price (₹) *"
              type="number"
              required
              value={dishForm.price}
              onChange={(e) => setDishForm((p) => ({ ...p, price: e.target.value }))}
            />
          </div>

          {!editingDish && (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Category"
                value={dishForm.categoryName}
                onChange={(e) => setDishForm((p) => ({ ...p, categoryName: e.target.value }))}
              />
              <div>
                <label className="block font-bold text-zinc-300 mb-1">Station</label>
                <select
                  value={dishForm.station}
                  onChange={(e) => setDishForm((p) => ({ ...p, station: e.target.value }))}
                  className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
                >
                  <option value="KITCHEN">KITCHEN</option>
                  <option value="BAR">BAR</option>
                  <option value="PASTRY">PASTRY</option>
                </select>
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="block font-bold text-zinc-300">Dish Photo (Upload or URL)</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={dishForm.image}
                onChange={(e) => setDishForm((p) => ({ ...p, image: e.target.value }))}
                placeholder="https://... or upload"
                className="flex-1 h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 text-white"
              />
              <label className="inline-flex items-center gap-1 rounded-xl bg-surface-2 border border-border-subtle px-3 h-10 cursor-pointer font-bold text-accent">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadingImg ? '...' : 'Upload'}</span>
                <input type="file" accept="image/*" onChange={handleUploadDishImg} className="hidden" />
              </label>
            </div>
          </div>

          <Input
            label="Description"
            value={dishForm.description}
            onChange={(e) => setDishForm((p) => ({ ...p, description: e.target.value }))}
          />
          <Input
            label="Key Ingredients (comma separated)"
            value={dishForm.ingredientsText}
            onChange={(e) => setDishForm((p) => ({ ...p, ingredientsText: e.target.value }))}
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-zinc-300 mb-1">Spice Level (0–3)</label>
              <select
                value={dishForm.spiceLevel}
                onChange={(e) => setDishForm((p) => ({ ...p, spiceLevel: Number(e.target.value) }))}
                className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
              >
                {SPICE_LABELS.map((lbl, i) => (
                  <option key={lbl} value={i}>{lbl}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-zinc-300 mb-1">Sweet Level (0–3)</label>
              <select
                value={dishForm.sweetLevel}
                onChange={(e) => setDishForm((p) => ({ ...p, sweetLevel: Number(e.target.value) }))}
                className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
              >
                {SWEET_LABELS.map((lbl, i) => (
                  <option key={lbl} value={i}>{lbl}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <Input
              label="Calories (kcal)"
              type="number"
              value={dishForm.calories}
              onChange={(e) => setDishForm((p) => ({ ...p, calories: e.target.value }))}
            />
            <Input
              label="Serving Size"
              value={dishForm.servingSize}
              onChange={(e) => setDishForm((p) => ({ ...p, servingSize: e.target.value }))}
            />
            <Input
              label="Prep Time (min)"
              type="number"
              value={dishForm.prepTimeMin}
              onChange={(e) => setDishForm((p) => ({ ...p, prepTimeMin: e.target.value }))}
            />
          </div>

          <Input
            label="Chef Note"
            value={dishForm.chefNote}
            onChange={(e) => setDishForm((p) => ({ ...p, chefNote: e.target.value }))}
          />

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-1.5 text-zinc-200">
              <input type="checkbox" checked={dishForm.isVeg} onChange={(e) => setDishForm((p) => ({ ...p, isVeg: e.target.checked }))} />
              Veg
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-200">
              <input type="checkbox" checked={dishForm.isJain} onChange={(e) => setDishForm((p) => ({ ...p, isJain: e.target.checked }))} />
              Jain
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-200">
              <input type="checkbox" checked={dishForm.isVegan} onChange={(e) => setDishForm((p) => ({ ...p, isVegan: e.target.checked }))} />
              Vegan
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-200">
              <input type="checkbox" checked={dishForm.isBestseller} onChange={(e) => setDishForm((p) => ({ ...p, isBestseller: e.target.checked }))} />
              Bestseller
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-200">
              <input type="checkbox" checked={dishForm.isAvailable} onChange={(e) => setDishForm((p) => ({ ...p, isAvailable: e.target.checked }))} />
              Available
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setDishModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Dish</Button>
          </div>
        </form>
      </Modal>

      {/* Staff Add/Edit Modal */}
      <Modal
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title={editingStaff ? `Edit User — ${editingStaff.email}` : 'Add Hotel User & Login Credentials'}
      >
        <form onSubmit={handleSaveStaff} className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Full Name *"
              required
              value={staffForm.name}
              onChange={(e) => setStaffForm((p) => ({ ...p, name: e.target.value }))}
            />
            <Input
              label="Login Email / Username *"
              type="email"
              required
              value={staffForm.email}
              onChange={(e) => setStaffForm((p) => ({ ...p, email: e.target.value }))}
            />
            <Input
              label={editingStaff ? 'New Password (optional)' : 'Password (or auto-generate)'}
              type="text"
              value={staffForm.password}
              onChange={(e) => setStaffForm((p) => ({ ...p, password: e.target.value }))}
            />
            <div>
              <label className="block font-bold text-zinc-300 mb-1">Role</label>
              <select
                value={staffForm.role}
                onChange={(e) => {
                  const r = e.target.value;
                  setStaffForm((p) => ({
                    ...p,
                    role: r,
                    allowedScreens: ROLE_DEFAULT_SCREENS[r] || ['waiter'],
                  }));
                }}
                className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
              >
                <option value="admin">admin</option>
                <option value="waiter">waiter</option>
                <option value="kitchen">kitchen</option>
                <option value="cashier">cashier</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="font-bold text-zinc-300">Allowed Screens for This User</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 rounded-xl bg-surface-2 p-2.5">
              {ALL_SCREENS.map((sc) => (
                <label key={sc.key} className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={staffForm.allowedScreens.includes(sc.key)}
                    onChange={() =>
                      setStaffForm((prev) => ({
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

          {editingStaff && (
            <label className="inline-flex items-center gap-2 text-zinc-200">
              <input
                type="checkbox"
                checked={staffForm.isActive}
                onChange={(e) => setStaffForm((p) => ({ ...p, isActive: e.target.checked }))}
              />
              Account Active
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setStaffModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save User</Button>
          </div>
        </form>
      </Modal>

      {/* Table Add/Edit Modal */}
      <Modal
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        title={editingTable ? `Edit Table — ${editingTable.name}` : 'Add Table'}
      >
        <form onSubmit={handleSaveTable} className="space-y-3 text-xs">
          <Input
            label="Table Name *"
            required
            placeholder="T7"
            value={tableForm.name}
            onChange={(e) => setTableForm((p) => ({ ...p, name: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Seats"
              type="number"
              min={1}
              value={tableForm.seats}
              onChange={(e) => setTableForm((p) => ({ ...p, seats: e.target.value }))}
            />
            <Input
              label="Section"
              value={tableForm.section}
              onChange={(e) => setTableForm((p) => ({ ...p, section: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setTableModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Table</Button>
          </div>
        </form>
      </Modal>

      {/* Read-Only Impersonation Modal */}
      <Modal open={impModalOpen} onClose={() => setImpModalOpen(false)} title="Start Read-Only Support View">
        <form onSubmit={handleStartImpersonation} className="space-y-3.5">
          <Input
            label="Support Reason (Required) *"
            required
            value={impReason}
            onChange={(e) => setImpReason(e.target.value)}
            placeholder="e.g. Investigating order KOT routing ticket #104"
          />
          <Input
            label="Session Duration (minutes, max 30)"
            type="number"
            min={1}
            max={30}
            value={impMinutes}
            onChange={(e) => setImpMinutes(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImpModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Enter Read-Only View</Button>
          </div>
        </form>
      </Modal>

      {/* Reveal PII Modal */}
      <Modal open={revealModalOpen} onClose={() => setRevealModalOpen(false)} title="Reveal Masked Customer Contact Data">
        <form onSubmit={handleRevealPii} className="space-y-3.5">
          <Input
            label="Reason for Revealing PII (Required) *"
            required
            value={revealReason}
            onChange={(e) => setRevealReason(e.target.value)}
            placeholder="e.g. Refund verification for customer support"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRevealModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Reveal &amp; Log Access</Button>
          </div>
        </form>
      </Modal>
      <CancelHotel />
    </div>
  );
}
