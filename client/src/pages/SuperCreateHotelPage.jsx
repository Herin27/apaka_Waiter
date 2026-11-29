import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  KeyRound,
  Utensils,
  Users,
  Plus,
  Trash2,
  Upload,
  CheckCircle2,
  Flame,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { superApi } from '../store/useSuperAuthStore';
import { Button, Card, Badge, Input } from '../components/ui';
import { formatCurrency } from '../utils/formatters';
import { ALL_SCREENS, ROLE_DEFAULT_SCREENS } from '../utils/screenPermissions';

const BACKEND_ORIGIN = (import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000').replace(/\/$/, '');
const resolveImg = (url) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  return `${BACKEND_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
};

const SPICE_LABELS = ['No Spice (0)', 'Mild (1)', 'Medium (2)', 'Spicy / Fiery (3)'];
const SWEET_LABELS = ['Not Sweet (0)', 'Light Sweet (1)', 'Medium Sweet (2)', 'Rich Sweet (3)'];

export default function SuperCreateHotelPage() {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [uploadingDishImg, setUploadingDishImg] = useState(false);
  const [createdSummary, setCreatedSummary] = useState(null);

  const [form, setForm] = useState({
    restaurantName: '',
    slug: '',
    city: '',
    address: '',
    gstin: '',
    fssai: '',
    tablesCount: 6,
    planCode: 'GROWTH',
    trialDays: 14,
    menuTemplate: 'NONE',
    ownerName: '',
    ownerEmail: '',
    ownerPassword: '',
    ownerPhone: '',
    allowedScreens: ALL_SCREENS.map((s) => s.key),
  });

  // Rich dish builder state
  const [dishDraft, setDishDraft] = useState({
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
  });
  const [menuItems, setMenuItems] = useState([]);

  // Staff user builder state
  const [staffDraft, setStaffDraft] = useState({
    name: '',
    email: '',
    password: '',
    role: 'waiter',
    allowedScreens: ['waiter'],
  });
  const [staffList, setStaffList] = useState([]);

  const toggleHotelScreen = (key) => {
    setForm((prev) => ({
      ...prev,
      allowedScreens: prev.allowedScreens.includes(key)
        ? prev.allowedScreens.filter((x) => x !== key)
        : [...prev.allowedScreens, key],
    }));
  };

  const handleUploadDishPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDishImg(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await superApi.post('/super/upload-image', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDishDraft((p) => ({ ...p, image: res.data.data.url }));
      toast.success('Dish photo uploaded');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Image upload failed');
    } finally {
      setUploadingDishImg(false);
    }
  };

  const handleAddDish = () => {
    if (!dishDraft.name.trim() || dishDraft.price === '') {
      toast.error('Enter dish name and price first');
      return;
    }
    setMenuItems((prev) => [
      ...prev,
      {
        ...dishDraft,
        name: dishDraft.name.trim(),
        price: Number(dishDraft.price),
        spiceLevel: Number(dishDraft.spiceLevel || 0),
        sweetLevel: Number(dishDraft.sweetLevel || 0),
        calories: Number(dishDraft.calories || 0),
        prepTimeMin: Number(dishDraft.prepTimeMin || 12),
        ingredientsList: dishDraft.ingredientsText
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      },
    ]);
    setDishDraft({
      name: '',
      categoryName: dishDraft.categoryName || 'Chef Specials',
      station: dishDraft.station || 'KITCHEN',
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
    });
    toast.success('Dish added to hotel menu list');
  };

  const handleAddStaff = () => {
    if (!staffDraft.name.trim() || !staffDraft.email.trim()) {
      toast.error('Enter staff name and login email/username');
      return;
    }
    setStaffList((prev) => [
      ...prev,
      {
        ...staffDraft,
        name: staffDraft.name.trim(),
        email: staffDraft.email.trim().toLowerCase(),
      },
    ]);
    setStaffDraft({
      name: '',
      email: '',
      password: '',
      role: 'waiter',
      allowedScreens: ['waiter'],
    });
    toast.success('Staff account added');
  };

  const handleCreateHotel = async (e) => {
    e.preventDefault();
    if (!form.restaurantName.trim() || !form.ownerEmail.trim()) {
      toast.error('Hotel name and admin login email are required');
      return;
    }
    setSubmitting(true);
    try {
      const res = await superApi.post('/super/restaurants', {
        ...form,
        tablesCount: Number(form.tablesCount || 4),
        trialDays: Number(form.trialDays ?? 14),
        initialMenuItems: menuItems,
        initialStaff: staffList,
      });
      setCreatedSummary(res.data.data);
      toast.success(`Hotel "${form.restaurantName}" created successfully!`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create hotel');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdSummary) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <Card glow className="p-6 space-y-5">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-7 w-7 text-emerald-400" />
            <div>
              <h1 className="text-xl font-extrabold text-white">
                {createdSummary.restaurant?.name} Is Live!
              </h1>
              <p className="text-xs text-zinc-400">
                Save or share these login credentials with the hotel team
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-surface-2 border border-border-subtle p-4 space-y-2 text-xs">
            <p className="font-bold text-accent uppercase tracking-wider">Hotel Admin Login Credentials</p>
            <p className="text-zinc-300">
              Username / Email: <strong className="text-white">{createdSummary.admin?.email}</strong>
            </p>
            <p className="text-zinc-300">
              Password: <code className="text-accent font-mono font-bold">{createdSummary.admin?.password}</code>
            </p>
            <p className="text-zinc-400">
              Allowed Screens: {(createdSummary.admin?.allowedScreens || []).join(', ')}
            </p>
          </div>

          {(createdSummary.staffCredentials || []).length > 0 && (
            <div className="rounded-2xl bg-surface-2 border border-border-subtle p-4 space-y-2 text-xs">
              <p className="font-bold text-white">Staff Credentials Created ({createdSummary.staffCredentials.length})</p>
              {createdSummary.staffCredentials.map((st) => (
                <div key={st.email} className="flex flex-wrap justify-between gap-2 border-t border-border-subtle pt-2">
                  <span>
                    <strong className="text-white">{st.name}</strong> ({st.role}) — {st.email}
                  </span>
                  <code className="text-accent font-mono">{st.password}</code>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              variant="primary"
              onClick={() => navigate(`/dashboard/super/hotels/${createdSummary.restaurant._id}/inspect`)}
            >
              Open Full Hotel Inspector &amp; Editor
            </Button>
            <Button variant="secondary" onClick={() => navigate('/dashboard/super/hotels')}>
              Back to Hotels List
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10">
      {/* Page Header */}
      <Card glow className="p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/dashboard/super/hotels">
            <Button size="sm" variant="secondary">
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
          </Link>
          <div>
            <Badge tone="orange">Full-Page Onboarding Studio</Badge>
            <h1 className="text-xl font-extrabold text-white mt-1">
              Create New Hotel / Restaurant
            </h1>
          </div>
        </div>
        <Button type="submit" form="create-hotel-form" variant="primary" loading={submitting}>
          Create Hotel &amp; Save Everything
        </Button>
      </Card>

      <form id="create-hotel-form" onSubmit={handleCreateHotel} className="space-y-6">
        {/* Section 1: Hotel Identity & Package */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-accent" />
            <h2 className="text-base font-extrabold text-white">1. Hotel Details &amp; Package</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <Input
              label="Hotel / Restaurant Name *"
              required
              placeholder="e.g. Royal Spice Dining"
              value={form.restaurantName}
              onChange={(e) => setForm((p) => ({ ...p, restaurantName: e.target.value }))}
            />
            <Input
              label="Custom URL Slug (optional)"
              placeholder="royal-spice-dining"
              value={form.slug}
              onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value }))}
            />
            <Input
              label="City"
              placeholder="Ahmedabad"
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
            />
            <Input
              label="GSTIN"
              placeholder="24AAAAA0000A1Z5"
              value={form.gstin}
              onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value }))}
            />
            <Input
              label="FSSAI Number"
              placeholder="10724001000456"
              value={form.fssai}
              onChange={(e) => setForm((p) => ({ ...p, fssai: e.target.value }))}
            />
            <Input
              label="Initial Tables Count"
              type="number"
              min={1}
              max={100}
              value={form.tablesCount}
              onChange={(e) => setForm((p) => ({ ...p, tablesCount: e.target.value }))}
            />
            <div className="md:col-span-2">
              <Input
                label="Full Address"
                placeholder="SG Highway, Ahmedabad, Gujarat"
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              />
            </div>
            <div>
              <label className="block font-bold text-zinc-300 mb-1">Subscription Package</label>
              <select
                value={form.planCode}
                onChange={(e) => setForm((p) => ({ ...p, planCode: e.target.value }))}
                className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
              >
                <option value="STARTER">STARTER Package</option>
                <option value="GROWTH">GROWTH Package</option>
                <option value="PRO">PRO Package</option>
              </select>
            </div>
          </div>

          <div className="pt-2 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-zinc-300">
                Hotel Screen Permissions ({form.allowedScreens.length} selected)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, allowedScreens: ALL_SCREENS.map((s) => s.key) }))}
                  className="text-accent hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, allowedScreens: ['admin', 'waiter', 'kitchen'] }))}
                  className="text-zinc-300 hover:underline cursor-pointer"
                >
                  Only Admin + Waiter + Kitchen
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-2xl bg-surface-2 p-3.5">
              {ALL_SCREENS.map((sc) => (
                <label key={sc.key} className="inline-flex items-center gap-2 text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.allowedScreens.includes(sc.key)}
                    onChange={() => toggleHotelScreen(sc.key)}
                    className="accent-[#E8591A]"
                  />
                  <span>{sc.label}</span>
                </label>
              ))}
            </div>
          </div>
        </Card>

        {/* Section 2: Hotel Admin Login Credentials */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-accent" />
            <h2 className="text-base font-extrabold text-white">
              2. Hotel Admin Login Username &amp; Password
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
            <Input
              label="Admin / Owner Name *"
              required
              placeholder="Rajesh Patel"
              value={form.ownerName}
              onChange={(e) => setForm((p) => ({ ...p, ownerName: e.target.value }))}
            />
            <Input
              label="Admin Login Email / Username *"
              type="email"
              required
              placeholder="admin@royalspice.in"
              value={form.ownerEmail}
              onChange={(e) => setForm((p) => ({ ...p, ownerEmail: e.target.value }))}
            />
            <Input
              label="Admin Password (or auto-generate)"
              type="text"
              placeholder="RoyalSpice@2026!"
              value={form.ownerPassword}
              onChange={(e) => setForm((p) => ({ ...p, ownerPassword: e.target.value }))}
            />
            <Input
              label="Owner Phone"
              placeholder="+91 98765 43210"
              value={form.ownerPhone}
              onChange={(e) => setForm((p) => ({ ...p, ownerPhone: e.target.value }))}
            />
          </div>
        </Card>

        {/* Section 3: Rich Menu Builder (Photo, Ingredients, Spice, Sweet Level, Calories, Chef Note) */}
        <Card className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Utensils className="h-5 w-5 text-accent" />
              <div>
                <h2 className="text-base font-extrabold text-white">
                  3. Menu &amp; Dish Experience Builder ({menuItems.length} custom dish(es))
                </h2>
                <p className="text-xs text-zinc-400">
                  Add dish photo, description, ingredients, spice level, sweet level, calories &amp; chef notes
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-zinc-400">Starter Template:</span>
              <select
                value={form.menuTemplate}
                onChange={(e) => setForm((p) => ({ ...p, menuTemplate: e.target.value }))}
                className="h-9 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
              >
                <option value="NONE">Only My Custom Dishes</option>
                <option value="CAFE">+ Cafe Starter Menu</option>
                <option value="INDIAN">+ Indian Starter Menu</option>
                <option value="FAST_FOOD">+ Fast Food Starter Menu</option>
              </select>
            </div>
          </div>

          <div className="rounded-2xl bg-surface-2 border border-border-subtle p-4 space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <Input
                label="Dish Name *"
                placeholder="Paneer Lababdar"
                value={dishDraft.name}
                onChange={(e) => setDishDraft((p) => ({ ...p, name: e.target.value }))}
              />
              <Input
                label="Category"
                placeholder="Main Course / Starters / Desserts"
                value={dishDraft.categoryName}
                onChange={(e) => setDishDraft((p) => ({ ...p, categoryName: e.target.value }))}
              />
              <Input
                label="Price (₹) *"
                type="number"
                min={0}
                placeholder="280"
                value={dishDraft.price}
                onChange={(e) => setDishDraft((p) => ({ ...p, price: e.target.value }))}
              />
              <div>
                <label className="block font-bold text-zinc-300 mb-1">Preparation Station</label>
                <select
                  value={dishDraft.station}
                  onChange={(e) => setDishDraft((p) => ({ ...p, station: e.target.value }))}
                  className="w-full h-10 rounded-xl bg-surface-1 border border-border-subtle px-3 font-bold text-white"
                >
                  <option value="KITCHEN">KITCHEN</option>
                  <option value="BAR">BAR / BEVERAGES</option>
                  <option value="PASTRY">PASTRY / DESSERTS</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <Input
                  label="Dish Description"
                  placeholder="Rich velvety tomato-cashew gravy finished with smoked fenugreek and cream..."
                  value={dishDraft.description}
                  onChange={(e) => setDishDraft((p) => ({ ...p, description: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <label className="block font-bold text-zinc-300">Dish Photo (Upload or URL)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="https://... or upload"
                    value={dishDraft.image}
                    onChange={(e) => setDishDraft((p) => ({ ...p, image: e.target.value }))}
                    className="flex-1 h-10 rounded-xl bg-surface-1 border border-border-subtle px-3 text-white"
                  />
                  <label className="inline-flex items-center gap-1 rounded-xl bg-surface-1 hover:bg-surface-3 border border-border-subtle px-3 h-10 cursor-pointer font-bold text-accent">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingDishImg ? '...' : 'Upload'}</span>
                    <input type="file" accept="image/*" onChange={handleUploadDishPhoto} className="hidden" />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="md:col-span-2">
                <Input
                  label="Key Ingredients (comma separated)"
                  placeholder="Cottage Cheese, Cashew Paste, Fresh Cream, Kasuri Methi, Cardamom"
                  value={dishDraft.ingredientsText}
                  onChange={(e) => setDishDraft((p) => ({ ...p, ingredientsText: e.target.value }))}
                />
              </div>
              <div>
                <label className="block font-bold text-zinc-300 mb-1">Spice Level (0–3)</label>
                <select
                  value={dishDraft.spiceLevel}
                  onChange={(e) => setDishDraft((p) => ({ ...p, spiceLevel: Number(e.target.value) }))}
                  className="w-full h-10 rounded-xl bg-surface-1 border border-border-subtle px-3 font-bold text-white"
                >
                  {SPICE_LABELS.map((lbl, idx) => (
                    <option key={lbl} value={idx}>{lbl}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-zinc-300 mb-1">Sweet Level (0–3)</label>
                <select
                  value={dishDraft.sweetLevel}
                  onChange={(e) => setDishDraft((p) => ({ ...p, sweetLevel: Number(e.target.value) }))}
                  className="w-full h-10 rounded-xl bg-surface-1 border border-border-subtle px-3 font-bold text-white"
                >
                  {SWEET_LABELS.map((lbl, idx) => (
                    <option key={lbl} value={idx}>{lbl}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <Input
                label="Calories (kcal)"
                type="number"
                min={0}
                placeholder="420"
                value={dishDraft.calories}
                onChange={(e) => setDishDraft((p) => ({ ...p, calories: e.target.value }))}
              />
              <Input
                label="Serving Size"
                placeholder="350g / Serves 2"
                value={dishDraft.servingSize}
                onChange={(e) => setDishDraft((p) => ({ ...p, servingSize: e.target.value }))}
              />
              <Input
                label="Chef's Special Note"
                placeholder="Best paired with Garlic Naan"
                value={dishDraft.chefNote}
                onChange={(e) => setDishDraft((p) => ({ ...p, chefNote: e.target.value }))}
              />
              <Button type="button" variant="primary" onClick={handleAddDish} className="h-10">
                <Plus className="h-4 w-4" />
                Add Dish to Menu
              </Button>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dishDraft.isVeg}
                  onChange={(e) => setDishDraft((p) => ({ ...p, isVeg: e.target.checked }))}
                  className="accent-[#E8591A]"
                />
                <span>Pure Veg</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dishDraft.isJain}
                  onChange={(e) => setDishDraft((p) => ({ ...p, isJain: e.target.checked }))}
                  className="accent-[#E8591A]"
                />
                <span>Jain Friendly</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dishDraft.isVegan}
                  onChange={(e) => setDishDraft((p) => ({ ...p, isVegan: e.target.checked }))}
                  className="accent-[#E8591A]"
                />
                <span>Vegan</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dishDraft.isBestseller}
                  onChange={(e) => setDishDraft((p) => ({ ...p, isBestseller: e.target.checked }))}
                  className="accent-[#E8591A]"
                />
                <span>Chef Bestseller</span>
              </label>
            </div>
          </div>

          {menuItems.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {menuItems.map((m, idx) => (
                <div key={idx} className="rounded-xl bg-surface-2 p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {m.image ? (
                      <img src={resolveImg(m.image)} alt={m.name} className="h-12 w-12 rounded-lg object-cover shrink-0" />
                    ) : (
                      <div className="h-12 w-12 rounded-lg bg-surface-1 flex items-center justify-center text-zinc-500 shrink-0">
                        <Utensils className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">
                        {m.name} • <span className="text-accent">{formatCurrency(m.price)}</span>
                      </p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {m.categoryName} • Spice {m.spiceLevel}/3 • Sweet {m.sweetLevel}/3
                        {m.ingredientsList?.length ? ` • ${m.ingredientsList.join(', ')}` : ''}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() => setMenuItems((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Section 4: Staff Accounts & Per-User Screen Permissions */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-accent" />
            <div>
              <h2 className="text-base font-extrabold text-white">
                4. Initial Staff Accounts &amp; Screen Permissions ({staffList.length} added)
              </h2>
              <p className="text-xs text-zinc-400">
                Create Waiter, Kitchen, Cashier, or Manager accounts with custom login IDs, passwords &amp; screen access
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-surface-2 border border-border-subtle p-4 space-y-3 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <Input
                label="Staff Name"
                placeholder="Suresh Kumar"
                value={staffDraft.name}
                onChange={(e) => setStaffDraft((p) => ({ ...p, name: e.target.value }))}
              />
              <Input
                label="Staff Login Email / Username"
                type="email"
                placeholder="kitchen@royalspice.in"
                value={staffDraft.email}
                onChange={(e) => setStaffDraft((p) => ({ ...p, email: e.target.value }))}
              />
              <Input
                label="Staff Password"
                type="text"
                placeholder="Kitchen@123"
                value={staffDraft.password}
                onChange={(e) => setStaffDraft((p) => ({ ...p, password: e.target.value }))}
              />
              <div>
                <label className="block font-bold text-zinc-300 mb-1">Role</label>
                <select
                  value={staffDraft.role}
                  onChange={(e) => {
                    const r = e.target.value;
                    setStaffDraft((p) => ({
                      ...p,
                      role: r,
                      allowedScreens: ROLE_DEFAULT_SCREENS[r] || ['waiter'],
                    }));
                  }}
                  className="w-full h-10 rounded-xl bg-surface-1 border border-border-subtle px-3 font-bold text-white"
                >
                  <option value="waiter">Waiter</option>
                  <option value="kitchen">Kitchen</option>
                  <option value="cashier">Cashier</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div>
              <p className="font-bold text-zinc-300 mb-1.5">Allowed Screens for This Staff User:</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {ALL_SCREENS.map((sc) => (
                  <label key={sc.key} className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={staffDraft.allowedScreens.includes(sc.key)}
                      onChange={() =>
                        setStaffDraft((prev) => ({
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

            <Button type="button" size="sm" variant="secondary" onClick={handleAddStaff}>
              <Plus className="h-3.5 w-3.5" />
              Add Staff Account to List
            </Button>
          </div>

          {staffList.length > 0 && (
            <div className="space-y-2 text-xs">
              {staffList.map((st, idx) => (
                <div key={idx} className="rounded-xl bg-surface-2 px-3.5 py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-bold text-white">
                      {st.name} <span className="text-zinc-400">({st.email})</span> • <Badge tone="orange">{st.role}</Badge>
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Password: <code className="text-accent">{st.password || 'Auto-generated'}</code> • Screens: {st.allowedScreens.join(', ')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() => setStaffList((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div className="flex justify-end gap-3">
          <Link to="/dashboard/super/hotels">
            <Button type="button" variant="secondary">Cancel</Button>
          </Link>
          <Button type="submit" variant="primary" size="lg" loading={submitting}>
            <Sparkles className="h-4 w-4" />
            Create Hotel &amp; Provision All Accounts
          </Button>
        </div>
      </form>
    </div>
  );
}
