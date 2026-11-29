import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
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
  QrCode,
  Copy,
  ExternalLink,
  Star,
} from "lucide-react";
import toast from "react-hot-toast";
import { superApi } from "../store/useSuperAuthStore";
import {
  Button,
  Card,
  Badge,
  Input,
  Modal,
  StatusPill,
} from "../components/ui";
import { formatCurrency } from "../utils/formatters";
import { ALL_SCREENS, ROLE_DEFAULT_SCREENS } from "../utils/screenPermissions";

const BACKEND_ORIGIN = (
  import.meta.env.VITE_SOCKET_URL || "http://localhost:5000"
).replace(/\/$/, "");
const resolveImg = (url) => {
  if (!url) return "";
  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("data:")
  )
    return url;
  return `${BACKEND_ORIGIN}${url.startsWith("/") ? "" : "/"}${url}`;
};

const TABS = [
  "overview",
  "tables",
  "menu",
  "staff",
  "orders",
  "payments",
  "feedback",
  "analytics",
  "errors",
];

const SPICE_LABELS = [
  "No Spice (0)",
  "Mild (1)",
  "Medium (2)",
  "Spicy / Fiery (3)",
];
const SWEET_LABELS = [
  "Not Sweet (0)",
  "Light Sweet (1)",
  "Medium Sweet (2)",
  "Rich Sweet (3)",
];

export default function SuperHotelInspectPage() {
  const { id } = useParams();
  const [activeTab, setActiveTab] = useState("overview");
  const [hotelDetail, setHotelDetail] = useState(null);
  const [overview, setOverview] = useState(null);
  const [rows, setRows] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [diagnostics, setDiagnostics] = useState(null);
  const [search, setSearch] = useState("");

  const [profileForm, setProfileForm] = useState({
    name: "",
    city: "",
    address: "",
    gstin: "",
    fssai: "",
    planCode: "GROWTH",
    notes: "",
    maxBranches: 5,
    maxTables: 50,
    maxStaff: 30,
    maxMenuItems: 300,
    allowedScreens: ALL_SCREENS.map((s) => s.key),
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [dishModalOpen, setDishModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [dishForm, setDishForm] = useState({
    name: "",
    categoryName: "Chef Specials",
    station: "KITCHEN",
    price: "",
    image: "",
    description: "",
    ingredientsText: "",
    spiceLevel: 1,
    sweetLevel: 0,
    calories: "",
    servingSize: "",
    chefNote: "",
    prepTimeMin: 15,
    isVeg: true,
    isJain: false,
    isVegan: false,
    isBestseller: false,
    isAvailable: true,
  });

  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [staffForm, setStaffForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    role: "waiter",
    isActive: true,
    allowedScreens: ["waiter"],
  });

  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState(null);
  const [tableForm, setTableForm] = useState({
    name: "",
    seats: 4,
    section: "Main Hall",
    shape: "SQUARE",
  });

  const [impModalOpen, setImpModalOpen] = useState(false);
  const [impReason, setImpReason] = useState("");
  const [impMinutes, setImpMinutes] = useState(15);
  const [revealModalOpen, setRevealModalOpen] = useState(false);
  const [revealReason, setRevealReason] = useState("");
  const [revealedCustomers, setRevealedCustomers] = useState(null);

  const loadHotelFullDetail = useCallback(async () => {
    if (!id) return;
    try {
      const res = await superApi.get(`/super/restaurants/${id}`);
      const d = res.data.data;
      setHotelDetail(d);
      const r = d.restaurant;
      setProfileForm({
        name: r.name || "",
        city: r.city || "",
        address: r.address || "",
        gstin: r.gstin || "",
        fssai: r.fssai || "",
        planCode: r.planCode || "GROWTH",
        notes: r.notes || "",
        maxBranches: r.limits?.maxBranches ?? 5,
        maxTables: r.limits?.maxTables ?? 50,
        maxStaff: r.limits?.maxStaff ?? 30,
        maxMenuItems: r.limits?.maxMenuItems ?? 300,
        allowedScreens:
          Array.isArray(r.allowedScreens) && r.allowedScreens.length > 0
            ? r.allowedScreens
            : ALL_SCREENS.map((s) => s.key),
      });
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to load hotel details",
      );
    }
  }, [id]);

  const loadTabData = useCallback(async () => {
    if (!id) return;
    try {
      if (activeTab === "overview") {
        const res = await superApi.get(
          `/super/restaurants/${id}/data/overview`,
        );
        setOverview(res.data.data.overview);
      } else if (activeTab === "analytics") {
        const res = await superApi.get(
          `/super/restaurants/${id}/data/analytics`,
        );
        setAnalytics(res.data.data.analytics);
      } else if (activeTab === "errors") {
        const res = await superApi.get(
          `/super/restaurants/${id}/data/diagnostics`,
        );
        setDiagnostics(res.data.data);
      } else {
        const q = new URLSearchParams({ section: activeTab, limit: "100" });
        if (search.trim()) q.set("search", search.trim());
        const res = await superApi.get(
          `/super/restaurants/${id}/data/browse?${q.toString()}`,
        );
        setRows(res.data.data.rows || []);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to inspect data");
    }
  }, [id, activeTab, search]);

  useEffect(() => {
    loadHotelFullDetail();
  }, [loadHotelFullDetail]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const primaryBranchSlug = hotelDetail?.branches?.[0]?.slug || "";

  const getTableQrUrl = (table) => {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:5173";
    return `${origin}/t/${primaryBranchSlug}/${table.qrToken}`;
  };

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
        note: "Updated hotel details & screen access from Inspector",
      });
      toast.success("Hotel details & screen permissions updated");
      loadHotelFullDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || "Update failed");
    } finally {
      setSavingProfile(false);
    }
  };

  const openCreateDish = () => {
    setEditingDish(null);
    setDishForm({
      name: "",
      categoryName: "Chef Specials",
      station: "KITCHEN",
      price: "",
      image: "",
      description: "",
      ingredientsText: "",
      spiceLevel: 1,
      sweetLevel: 0,
      calories: "",
      servingSize: "",
      chefNote: "",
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
      name: item.name?.en || "",
      categoryName: item.categoryId?.name?.en || "Chef Specials",
      station: "KITCHEN",
      price: item.price ?? 0,
      image: item.image || "",
      description: item.description?.en || "",
      ingredientsText: (item.ingredientsList || []).join(", "),
      spiceLevel: item.spiceLevel ?? 0,
      sweetLevel: item.sweetLevel ?? 0,
      calories: item.calories || "",
      servingSize: item.servingSize || "",
      chefNote: item.chefNote || "",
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
      fd.append("image", file);
      const res = await superApi.post("/super/upload-image", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setDishForm((p) => ({ ...p, image: res.data.data.url }));
      toast.success("Photo uploaded");
    } catch {
      toast.error("Photo upload failed");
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
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      };
      if (editingDish) {
        await superApi.patch(
          `/super/restaurants/${id}/menu-items/${editingDish._id}`,
          payload,
        );
        toast.success("Dish updated");
      } else {
        await superApi.post(`/super/restaurants/${id}/menu-items`, payload);
        toast.success("Dish added to hotel menu");
      }
      setDishModalOpen(false);
      loadTabData();
      loadHotelFullDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save dish");
    }
  };

  const handleDeleteDish = async (itemId) => {
    if (!window.confirm("Delete this dish from the hotel menu?")) return;
    try {
      await superApi.delete(`/super/restaurants/${id}/menu-items/${itemId}`);
      toast.success("Dish deleted");
      loadTabData();
      loadHotelFullDetail();
    } catch {
      toast.error("Failed to delete dish");
    }
  };

  const openCreateStaffModal = () => {
    setEditingStaff(null);
    setStaffForm({
      name: "",
      email: "",
      phone: "",
      password: "",
      role: "waiter",
      isActive: true,
      allowedScreens: ["waiter"],
    });
    setStaffModalOpen(true);
  };

  const openEditStaffModal = (st) => {
    setEditingStaff(st);
    setStaffForm({
      name: st.name || "",
      email: st.email || "",
      phone: st.phone || "",
      password: "",
      role: st.role || "waiter",
      isActive: st.isActive !== false,
      allowedScreens:
        Array.isArray(st.allowedScreens) && st.allowedScreens.length > 0
          ? st.allowedScreens
          : ROLE_DEFAULT_SCREENS[st.role] || [],
    });
    setStaffModalOpen(true);
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    try {
      if (editingStaff) {
        await superApi.patch(
          `/super/restaurants/${id}/users/${editingStaff._id}/permissions`,
          {
            name: staffForm.name,
            email: staffForm.email,
            phone: staffForm.phone,
            role: staffForm.role,
            isActive: staffForm.isActive,
            allowedScreens: staffForm.allowedScreens,
            ...(staffForm.password.trim()
              ? { newPassword: staffForm.password.trim() }
              : {}),
          },
        );
        toast.success("User credentials & permissions updated");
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
        toast.success(
          `Created ${created.email} | Password: ${created.password}`,
          { duration: 10000 },
        );
      }
      setStaffModalOpen(false);
      loadTabData();
      loadHotelFullDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save user");
    }
  };

  const handleDeleteStaff = async (userId, email) => {
    if (!window.confirm(`Delete user "${email}" permanently?`)) return;
    try {
      await superApi.delete(`/super/restaurants/${id}/users/${userId}`);
      toast.success("User deleted");
      loadTabData();
      loadHotelFullDetail();
    } catch {
      toast.error("Failed to delete user");
    }
  };

  const openCreateTable = () => {
    setEditingTable(null);
    setTableForm({ name: "", seats: 4, section: "Main Hall", shape: "SQUARE" });
    setTableModalOpen(true);
  };

  const openEditTable = (t) => {
    setEditingTable(t);
    setTableForm({
      name: t.name || "",
      seats: t.seats || 4,
      section: t.section || "Main Hall",
      shape: t.shape || "SQUARE",
    });
    setTableModalOpen(true);
  };

  const handleSaveTable = async (e) => {
    e.preventDefault();
    try {
      if (editingTable) {
        await superApi.patch(
          `/super/restaurants/${id}/tables/${editingTable._id}`,
          tableForm,
        );
        toast.success("Table updated");
      } else {
        await superApi.post(`/super/restaurants/${id}/tables`, tableForm);
        toast.success("Table created");
      }
      setTableModalOpen(false);
      loadTabData();
      loadHotelFullDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save table");
    }
  };

  const handleDeleteTable = async (tableId) => {
    if (!window.confirm("Delete this table?")) return;
    try {
      await superApi.delete(`/super/restaurants/${id}/tables/${tableId}`);
      toast.success("Table deleted");
      loadTabData();
      loadHotelFullDetail();
    } catch {
      toast.error("Failed to delete table");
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
      const expiresAt = new Date(
        Date.now() + data.expiresInMinutes * 60 * 1000,
      ).toISOString();
      localStorage.setItem("aw_impersonation_token", data.impersonationToken);
      localStorage.setItem(
        "aw_impersonation_meta",
        JSON.stringify({
          hotelName: data.restaurant.name,
          expiresAt,
          reason: impReason,
        }),
      );
      window.dispatchEvent(new Event("impersonation:changed"));
      setImpModalOpen(false);
      setImpReason("");
      toast.success("Read-only support session started");
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Could not start support view",
      );
    }
  };

  const handleRevealPii = async (e) => {
    e.preventDefault();
    try {
      const res = await superApi.post(
        `/super/restaurants/${id}/data/reveal-pii`,
        {
          reason: revealReason,
        },
      );
      setRevealedCustomers(res.data.data.customers || []);
      setRevealModalOpen(false);
      setRevealReason("");
      toast.success("Customer contact details revealed");
    } catch (err) {
      toast.error(err.response?.data?.message || "Reveal denied");
    }
  };

  const handleExportCsv = () => {
    const csvRows = [
      JSON.stringify(rows[0] ? Object.keys(rows[0]) : ["id"]),
      ...rows.map((r) =>
        JSON.stringify(
          Object.values(r).map((v) =>
            typeof v === "object" ? JSON.stringify(v) : v,
          ),
        ),
      ),
    ];
    const blob = new Blob([csvRows.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `inspect-${activeTab}-${id}.csv`;
    a.click();
  };

  return (
    <div className="space-y-5 pb-10">
      <Card
        glow
        className="p-5 flex flex-wrap items-center justify-between gap-3"
      >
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
              {hotelDetail?.restaurant?.name || "Hotel Workspace"}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setRevealModalOpen(true)}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
            Reveal PII
          </Button>
          <Button size="sm" variant="secondary" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setImpModalOpen(true)}
          >
            <Eye className="h-3.5 w-3.5" />
            View as Hotel
          </Button>
        </div>
      </Card>

      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setActiveTab(t)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold capitalize cursor-pointer ${
              activeTab === t
                ? "bg-accent text-white"
                : "bg-surface-2 text-zinc-400 hover:text-white"
            }`}
          >
            {t === "tables" ? "Tables & QR Codes" : t}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          {overview && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <Card className="p-4">
                Orders Today:{" "}
                <strong className="text-white text-lg block">
                  {overview.ordersToday}
                </strong>
              </Card>
              <Card className="p-4">
                Orders This Month:{" "}
                <strong className="text-white text-lg block">
                  {overview.ordersThisMonth}
                </strong>
              </Card>
              <Card className="p-4">
                Revenue This Month:{" "}
                <strong className="text-emerald-400 text-lg block">
                  {formatCurrency(overview.revenueThisMonth)}
                </strong>
              </Card>
              <Card className="p-4">
                Tables / Staff / Dishes:{" "}
                <strong className="text-white text-lg block">
                  {hotelDetail?.usage?.tables ?? 0} / {overview.staffCount} /{" "}
                  {overview.menuItemsCount}
                </strong>
              </Card>
            </div>
          )}

          <Card className="p-6 space-y-4 text-xs">
            <h2 className="text-base font-extrabold text-white">
              Edit Hotel Profile, Package &amp; Screen Access
            </h2>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <Input
                  label="Hotel Name"
                  value={profileForm.name}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, name: e.target.value }))
                  }
                />
                <Input
                  label="City"
                  value={profileForm.city}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, city: e.target.value }))
                  }
                />
                <div>
                  <label className="block font-bold text-zinc-300 mb-1">
                    Package
                  </label>
                  <select
                    value={profileForm.planCode}
                    onChange={(e) =>
                      setProfileForm((p) => ({
                        ...p,
                        planCode: e.target.value,
                      }))
                    }
                    className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
                  >
                    <option value="STARTER">STARTER (₹499/mo)</option>
                    <option value="GROWTH">GROWTH (₹999/mo)</option>
                    <option value="PRO">PRO (₹1,999/mo)</option>
                  </select>
                </div>
                <Input
                  label="GSTIN"
                  value={profileForm.gstin}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, gstin: e.target.value }))
                  }
                />
                <Input
                  label="FSSAI"
                  value={profileForm.fssai}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, fssai: e.target.value }))
                  }
                />
                <Input
                  label="Address"
                  value={profileForm.address}
                  onChange={(e) =>
                    setProfileForm((p) => ({ ...p, address: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-2">
                <p className="font-bold text-zinc-300">
                  Allowed Screens for This Hotel
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-surface-2 p-3">
                  {ALL_SCREENS.map((sc) => (
                    <label
                      key={sc.key}
                      className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer"
                    >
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

      {/* TABLES & LIVE QR CODES TAB */}
      {activeTab === "tables" && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-white">
                Tables &amp; Customer QR Links ({rows.length})
              </h2>
              <p className="text-zinc-400">
                Preview, copy, or open any table&apos;s live customer QR
                ordering menu
              </p>
            </div>
            <Button size="sm" variant="primary" onClick={openCreateTable}>
              <Plus className="h-3.5 w-3.5" />
              Add Table
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rows.map((t) => {
              const qrUrl = getTableQrUrl(t);
              const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(qrUrl)}`;
              return (
                <div
                  key={t._id}
                  className="rounded-2xl bg-surface-2 border border-border-subtle p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-white text-base">
                          {t.name}
                        </span>
                        <StatusPill status={t.status || "EMPTY"} />
                      </div>
                      <p className="text-zinc-400 mt-0.5">
                        {t.section || "Main Hall"} • {t.seats} seats
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openEditTable(t)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleDeleteTable(t._id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-xl bg-surface-1 p-2.5 border border-border-subtle">
                    <img
                      src={qrImgUrl}
                      alt={`QR ${t.name}`}
                      className="h-20 w-20 rounded-lg bg-white p-1 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-[10px] font-mono text-zinc-400 truncate">
                        Token: {t.qrToken}
                      </p>
                      <p className="text-[11px] text-accent truncate font-mono">
                        {qrUrl}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(qrUrl);
                            toast.success(`Copied QR link for ${t.name}`);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-surface-2 hover:bg-surface-3 px-2 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          Copy Link
                        </button>
                        <a
                          href={qrUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-accent/20 hover:bg-accent/30 px-2 py-1 text-[11px] font-bold text-accent"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Open QR
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* MENU TAB */}
      {activeTab === "menu" && (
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
              <p className="text-zinc-400">
                No dishes in this hotel yet. Click Add Dish to Menu.
              </p>
            ) : (
              rows.map((item) => (
                <div
                  key={item._id}
                  className="rounded-2xl bg-surface-2 border border-border-subtle p-3.5 flex justify-between gap-3"
                >
                  <div className="flex gap-3 min-w-0">
                    {item.image ? (
                      <img
                        src={resolveImg(item.image)}
                        alt={item.name?.en}
                        className="h-16 w-16 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <div className="h-16 w-16 rounded-xl bg-surface-1 flex items-center justify-center text-zinc-500 shrink-0">
                        <Utensils className="h-5 w-5" />
                      </div>
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-white text-sm">
                          {item.name?.en}
                        </span>
                        <Badge tone={item.isVeg ? "green" : "red"}>
                          {item.isVeg ? "Veg" : "Non-Veg"}
                        </Badge>
                        {item.isJain && <Badge tone="green">Jain</Badge>}
                        {item.isBestseller && (
                          <Badge tone="orange">Bestseller</Badge>
                        )}
                      </div>
                      <p className="text-accent font-extrabold">
                        {formatCurrency(item.price)}
                      </p>
                      {item.description?.en && (
                        <p className="text-zinc-400 line-clamp-1">
                          {item.description.en}
                        </p>
                      )}
                      <p className="text-[11px] text-zinc-400">
                        Spice: {item.spiceLevel ?? 0}/3 • Sweet:{" "}
                        {item.sweetLevel ?? 0}/3
                        {item.calories ? ` • ${item.calories} kcal` : ""}
                      </p>
                      {(item.ingredientsList || []).length > 0 && (
                        <p className="text-[11px] text-zinc-300 truncate">
                          Ingredients: {item.ingredientsList.join(", ")}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openEditDish(item)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleDeleteDish(item._id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {/* STAFF TAB */}
      {activeTab === "staff" && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-white">
                Hotel Users, Login IDs, Passwords &amp; Screen Permissions
              </h2>
              <p className="text-zinc-400">
                Add, edit username/password, change screens, or delete any
                account for this hotel
              </p>
            </div>
            <Button size="sm" variant="primary" onClick={openCreateStaffModal}>
              <UserPlus className="h-3.5 w-3.5" />
              Add User / Staff Account
            </Button>
          </div>

          <div className="space-y-2.5">
            {rows.map((st) => (
              <div
                key={st._id}
                className="rounded-xl bg-surface-2 p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white text-sm">
                      {st.name}
                    </span>
                    <Badge tone="orange">{st.role}</Badge>
                    <Badge tone={st.isActive ? "green" : "red"}>
                      {st.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <p className="text-zinc-300">
                    Login Email / ID:{" "}
                    <code className="text-accent">{st.email}</code>
                    {st.phone ? ` • ${st.phone}` : ""}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Allowed Screens:{" "}
                    <strong className="text-zinc-200">
                      {(Array.isArray(st.allowedScreens)
                        ? st.allowedScreens
                        : ROLE_DEFAULT_SCREENS[st.role] || []
                      ).join(", ")}
                    </strong>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openEditStaffModal(st)}
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit ID / Password / Screens
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => handleDeleteStaff(st._id, st.email)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* STRUCTURED ORDERS TAB (NO RAW JSON!) */}
      {activeTab === "orders" && (
        <Card className="p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-white">
              Hotel Orders ({rows.length})
            </h2>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by Order #..."
              className="h-9 rounded-xl bg-surface-2 border border-border-subtle px-3 text-white"
            />
          </div>
          {rows.length === 0 ? (
            <p className="text-zinc-400">No orders placed at this hotel yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {rows.map((o) => (
                <div
                  key={o._id}
                  className="rounded-2xl bg-surface-2 border border-border-subtle p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-sm text-accent">
                        {o.orderNo}
                      </span>
                      <Badge tone="zinc">Table {o.tableId?.name || "—"}</Badge>
                    </div>
                    <StatusPill status={o.status} />
                  </div>
                  <div className="space-y-1 border-y border-border-subtle py-2">
                    {(o.items || []).map((it, i) => (
                      <div
                        key={i}
                        className="flex justify-between text-zinc-200"
                      >
                        <span>
                          {it.qty}× {it.name}
                        </span>
                        <span>
                          {formatCurrency(
                            Number(it.price || 0) * Number(it.qty || 1),
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-zinc-400">
                      {new Date(o.createdAt).toLocaleString("en-IN")}
                    </span>
                    <strong className="text-sm text-white">
                      Total: {formatCurrency(o.total)}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* STRUCTURED PAYMENTS TAB */}
      {activeTab === "payments" && (
        <Card className="p-5 space-y-3 text-xs">
          <h2 className="text-base font-extrabold text-white">
            Hotel Payments ({rows.length})
          </h2>
          {rows.length === 0 ? (
            <p className="text-zinc-400">No payments recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {rows.map((p) => (
                <div
                  key={p._id}
                  className="rounded-xl bg-surface-2 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-bold text-white">{p.method}</span>{" "}
                    <span className="text-zinc-400">
                      •{" "}
                      {new Date(p.paidAt || p.createdAt).toLocaleString(
                        "en-IN",
                      )}
                    </span>
                    {p.transactionRef && (
                      <span className="text-zinc-500 font-mono">
                        {" "}
                        • Ref: {p.transactionRef}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <strong className="text-emerald-400 text-sm">
                      {formatCurrency(p.amount)}
                    </strong>
                    <Badge tone={p.status === "COMPLETED" ? "green" : "amber"}>
                      {p.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* STRUCTURED FEEDBACK TAB */}
      {activeTab === "feedback" && (
        <Card className="p-5 space-y-3 text-xs">
          <h2 className="text-base font-extrabold text-white">
            Guest Reviews &amp; Issue Reports ({rows.length})
          </h2>
          {rows.length === 0 ? (
            <p className="text-zinc-400">No guest reviews submitted yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {rows.map((fb) => (
                <div
                  key={fb._id}
                  className="rounded-2xl bg-surface-2 border border-border-subtle p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">
                      {fb.guestName || "Guest"}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`h-3.5 w-3.5 ${idx < fb.rating ? "fill-amber-400 text-amber-400" : "text-zinc-600"}`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-zinc-400">
                    <span>Food: {fb.foodRating || fb.rating}★</span>
                    <span>Service: {fb.serviceRating || fb.rating}★</span>
                    {fb.issueCategory && fb.issueCategory !== "NONE" && (
                      <Badge tone="red">
                        Issue: {fb.issueCategory.replace("_", " ")}
                      </Badge>
                    )}
                  </div>
                  <p className="text-zinc-200">
                    {fb.comment || "No comment written."}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {new Date(fb.createdAt).toLocaleString("en-IN")}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* STRUCTURED ANALYTICS TAB */}
      {activeTab === "analytics" && analytics && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <Card className="p-5 space-y-2.5">
            <h3 className="font-extrabold text-white">Top Selling Dishes</h3>
            {(analytics.topItems || []).length === 0 ? (
              <p className="text-zinc-400">No item sales data yet.</p>
            ) : (
              (analytics.topItems || []).map((item) => (
                <div
                  key={item._id}
                  className="flex justify-between rounded-xl bg-surface-2 px-3 py-2"
                >
                  <span className="font-semibold text-white">
                    {item._id} ({item.qty})
                  </span>
                  <strong className="text-accent">
                    {formatCurrency(item.revenue)}
                  </strong>
                </div>
              ))
            )}
          </Card>

          <Card className="p-5 space-y-2.5">
            <h3 className="font-extrabold text-white">Orders by Status</h3>
            {(analytics.byStatus || []).length === 0 ? (
              <p className="text-zinc-400">No order stats yet.</p>
            ) : (
              (analytics.byStatus || []).map((st) => (
                <div
                  key={st._id}
                  className="flex justify-between rounded-xl bg-surface-2 px-3 py-2"
                >
                  <StatusPill status={st._id} />
                  <strong className="text-white">
                    {st.count} ({formatCurrency(st.amount)})
                  </strong>
                </div>
              ))
            )}
          </Card>

          <Card className="p-5 space-y-2.5">
            <h3 className="font-extrabold text-white">
              Revenue by Payment Method
            </h3>
            {(analytics.byPaymentMethod || []).length === 0 ? (
              <p className="text-zinc-400">No payment stats yet.</p>
            ) : (
              (analytics.byPaymentMethod || []).map((pm) => (
                <div
                  key={pm._id}
                  className="flex justify-between rounded-xl bg-surface-2 px-3 py-2"
                >
                  <span className="font-bold text-white">
                    {pm._id} ({pm.count})
                  </span>
                  <strong className="text-emerald-400">
                    {formatCurrency(pm.total)}
                  </strong>
                </div>
              ))
            )}
          </Card>
        </div>
      )}

      {activeTab === "errors" && diagnostics && (
        <Card className="p-5 space-y-2 text-xs">
          <p className="font-bold text-white">
            Last 24h Errors ({diagnostics.recentErrors?.length || 0})
          </p>
          {(diagnostics.recentErrors || []).length === 0 ? (
            <p className="text-zinc-400">
              No system errors logged in the last 24 hours.
            </p>
          ) : (
            (diagnostics.recentErrors || []).map((err) => (
              <div
                key={err._id}
                className="rounded-xl bg-red-500/10 border border-red-500/30 p-3"
              >
                <p className="font-bold text-red-300">
                  {err.source} • {err.message}
                </p>
              </div>
            ))
          )}
        </Card>
      )}

      {/* Dish Modal */}
      <Modal
        open={dishModalOpen}
        onClose={() => setDishModalOpen(false)}
        title={
          editingDish
            ? `Edit Dish — ${editingDish.name?.en}`
            : "Add New Dish to Menu"
        }
      >
        <form
          onSubmit={handleSaveDish}
          className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1"
        >
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Dish Name *"
              required
              value={dishForm.name}
              onChange={(e) =>
                setDishForm((p) => ({ ...p, name: e.target.value }))
              }
            />
            <Input
              label="Price (₹) *"
              type="number"
              required
              value={dishForm.price}
              onChange={(e) =>
                setDishForm((p) => ({ ...p, price: e.target.value }))
              }
            />
          </div>
          {!editingDish && (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Category"
                value={dishForm.categoryName}
                onChange={(e) =>
                  setDishForm((p) => ({ ...p, categoryName: e.target.value }))
                }
              />
              <div>
                <label className="block font-bold text-zinc-300 mb-1">
                  Station
                </label>
                <select
                  value={dishForm.station}
                  onChange={(e) =>
                    setDishForm((p) => ({ ...p, station: e.target.value }))
                  }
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
            <label className="block font-bold text-zinc-300">
              Dish Photo (Upload or URL)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={dishForm.image}
                onChange={(e) =>
                  setDishForm((p) => ({ ...p, image: e.target.value }))
                }
                placeholder="https://... or upload"
                className="flex-1 h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 text-white"
              />
              <label className="inline-flex items-center gap-1 rounded-xl bg-surface-2 border border-border-subtle px-3 h-10 cursor-pointer font-bold text-accent">
                <Upload className="h-3.5 w-3.5" />
                <span>{uploadingImg ? "..." : "Upload"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadDishImg}
                  className="hidden"
                />
              </label>
            </div>
          </div>
          <Input
            label="Description"
            value={dishForm.description}
            onChange={(e) =>
              setDishForm((p) => ({ ...p, description: e.target.value }))
            }
          />
          <Input
            label="Key Ingredients (comma separated)"
            value={dishForm.ingredientsText}
            onChange={(e) =>
              setDishForm((p) => ({ ...p, ingredientsText: e.target.value }))
            }
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-zinc-300 mb-1">
                Spice Level (0–3)
              </label>
              <select
                value={dishForm.spiceLevel}
                onChange={(e) =>
                  setDishForm((p) => ({
                    ...p,
                    spiceLevel: Number(e.target.value),
                  }))
                }
                className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
              >
                {SPICE_LABELS.map((lbl, i) => (
                  <option key={lbl} value={i}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-zinc-300 mb-1">
                Sweet Level (0–3)
              </label>
              <select
                value={dishForm.sweetLevel}
                onChange={(e) =>
                  setDishForm((p) => ({
                    ...p,
                    sweetLevel: Number(e.target.value),
                  }))
                }
                className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
              >
                {SWEET_LABELS.map((lbl, i) => (
                  <option key={lbl} value={i}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <Input
              label="Calories (kcal)"
              type="number"
              value={dishForm.calories}
              onChange={(e) =>
                setDishForm((p) => ({ ...p, calories: e.target.value }))
              }
            />
            <Input
              label="Serving Size"
              value={dishForm.servingSize}
              onChange={(e) =>
                setDishForm((p) => ({ ...p, servingSize: e.target.value }))
              }
            />
            <Input
              label="Prep Time (min)"
              type="number"
              value={dishForm.prepTimeMin}
              onChange={(e) =>
                setDishForm((p) => ({ ...p, prepTimeMin: e.target.value }))
              }
            />
          </div>
          <Input
            label="Chef Note"
            value={dishForm.chefNote}
            onChange={(e) =>
              setDishForm((p) => ({ ...p, chefNote: e.target.value }))
            }
          />
          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-1.5 text-zinc-200">
              <input
                type="checkbox"
                checked={dishForm.isVeg}
                onChange={(e) =>
                  setDishForm((p) => ({ ...p, isVeg: e.target.checked }))
                }
              />{" "}
              Veg
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-200">
              <input
                type="checkbox"
                checked={dishForm.isJain}
                onChange={(e) =>
                  setDishForm((p) => ({ ...p, isJain: e.target.checked }))
                }
              />{" "}
              Jain
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-200">
              <input
                type="checkbox"
                checked={dishForm.isVegan}
                onChange={(e) =>
                  setDishForm((p) => ({ ...p, isVegan: e.target.checked }))
                }
              />{" "}
              Vegan
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-200">
              <input
                type="checkbox"
                checked={dishForm.isBestseller}
                onChange={(e) =>
                  setDishForm((p) => ({ ...p, isBestseller: e.target.checked }))
                }
              />{" "}
              Bestseller
            </label>
            <label className="inline-flex items-center gap-1.5 text-zinc-200">
              <input
                type="checkbox"
                checked={dishForm.isAvailable}
                onChange={(e) =>
                  setDishForm((p) => ({ ...p, isAvailable: e.target.checked }))
                }
              />{" "}
              Available
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDishModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Dish
            </Button>
          </div>
        </form>
      </Modal>

      {/* Staff Modal */}
      <Modal
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title={
          editingStaff
            ? `Edit User — ${editingStaff.email}`
            : "Add Hotel User & Login Credentials"
        }
      >
        <form
          onSubmit={handleSaveStaff}
          className="space-y-3 text-xs max-h-[75vh] overflow-y-auto pr-1"
        >
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Full Name *"
              required
              value={staffForm.name}
              onChange={(e) =>
                setStaffForm((p) => ({ ...p, name: e.target.value }))
              }
            />
            <Input
              label="Login Email / Username *"
              type="email"
              required
              value={staffForm.email}
              onChange={(e) =>
                setStaffForm((p) => ({ ...p, email: e.target.value }))
              }
            />
            <Input
              label={
                editingStaff
                  ? "New Password (optional)"
                  : "Password (or auto-generate)"
              }
              type="text"
              value={staffForm.password}
              onChange={(e) =>
                setStaffForm((p) => ({ ...p, password: e.target.value }))
              }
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
                    allowedScreens: ROLE_DEFAULT_SCREENS[r] || ["waiter"],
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
            <p className="font-bold text-zinc-300">
              Allowed Screens for This User
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 rounded-xl bg-surface-2 p-2.5">
              {ALL_SCREENS.map((sc) => (
                <label
                  key={sc.key}
                  className="inline-flex items-center gap-1.5 text-zinc-200 cursor-pointer"
                >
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
                onChange={(e) =>
                  setStaffForm((p) => ({ ...p, isActive: e.target.checked }))
                }
              />
              Account Active
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setStaffModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save User
            </Button>
          </div>
        </form>
      </Modal>

      {/* Table Modal */}
      <Modal
        open={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        title={editingTable ? `Edit Table — ${editingTable.name}` : "Add Table"}
      >
        <form onSubmit={handleSaveTable} className="space-y-3 text-xs">
          <Input
            label="Table Name *"
            required
            placeholder="T7"
            value={tableForm.name}
            onChange={(e) =>
              setTableForm((p) => ({ ...p, name: e.target.value }))
            }
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Seats"
              type="number"
              min={1}
              value={tableForm.seats}
              onChange={(e) =>
                setTableForm((p) => ({ ...p, seats: e.target.value }))
              }
            />
            <Input
              label="Section"
              value={tableForm.section}
              onChange={(e) =>
                setTableForm((p) => ({ ...p, section: e.target.value }))
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setTableModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Table
            </Button>
          </div>
        </form>
      </Modal>

      {/* Impersonation Modal */}
      <Modal
        open={impModalOpen}
        onClose={() => setImpModalOpen(false)}
        title="Start Read-Only Support View"
      >
        <form onSubmit={handleStartImpersonation} className="space-y-3.5">
          <Input
            label="Support Reason (Required) *"
            required
            value={impReason}
            onChange={(e) => setImpReason(e.target.value)}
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
            <Button variant="secondary" onClick={() => setImpModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Enter Read-Only View
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reveal PII Modal */}
      <Modal
        open={revealModalOpen}
        onClose={() => setRevealModalOpen(false)}
        title="Reveal Masked Customer Contact Data"
      >
        <form onSubmit={handleRevealPii} className="space-y-3.5">
          <Input
            label="Reason for Revealing PII (Required) *"
            required
            value={revealReason}
            onChange={(e) => setRevealReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setRevealModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Reveal &amp; Log Access
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
