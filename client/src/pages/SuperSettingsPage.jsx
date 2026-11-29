import { useCallback, useEffect, useState } from "react";
import { UserPlus, Settings, Users, Save, Building2 } from "lucide-react";
import toast from "react-hot-toast";
import { superApi, useSuperAuthStore } from "../store/useSuperAuthStore";
import { Button, Card, Input, Badge } from "../components/ui";
import SuperTwoFactorSetupCard from "./SuperTwoFactorSetupCard";

export default function SuperSettingsPage() {
  const superUser = useSuperAuthStore((s) => s.superUser);
  const isOwner = (superUser?.superRole || "OWNER") === "OWNER";

  const [teamMembers, setTeamMembers] = useState([]);
  const [teamForm, setTeamForm] = useState({
    name: "",
    email: "",
    password: "",
    superRole: "SUPPORT",
  });
  const [creating, setCreating] = useState(false);

  const [platformForm, setPlatformForm] = useState({
    companyName: "HeryxStudio",
    ownerAlertEmail: "patelherin15@gmail.com",
    defaultSetupFee: 12000,
    supportEmail: "support@heryxstudio.in",
    supportPhone: "",
    upiId: "",
    gstin: "",
    defaultGraceDays: 5,
    autoSuspendEnabled: true,
  });
  const [savingPlatform, setSavingPlatform] = useState(false);

  const loadSettingsAndTeam = useCallback(async () => {
    try {
      const [platRes, teamRes] = await Promise.all([
        superApi.get("/super/platform-settings"),
        isOwner
          ? superApi.get("/super/team")
          : Promise.resolve({ data: { data: { members: [] } } }),
      ]);
      const ps = platRes.data.data.settings || {};
      setPlatformForm({
        companyName: ps.companyName || "HeryxStudio",
        ownerAlertEmail: ps.ownerAlertEmail || "patelherin15@gmail.com",
        defaultSetupFee: ps.defaultSetupFee ?? 12000,
        supportEmail: ps.supportEmail || "support@heryxstudio.in",
        supportPhone: ps.supportPhone || "",
        upiId: ps.upiId || "",
        gstin: ps.gstin || "",
        defaultGraceDays: ps.defaultGraceDays ?? 5,
        autoSuspendEnabled: ps.autoSuspendEnabled !== false,
      });
      setTeamMembers(teamRes.data.data.members || []);
    } catch {}
  }, [isOwner]);

  useEffect(() => {
    loadSettingsAndTeam();
  }, [loadSettingsAndTeam]);

  const handleSavePlatformSettings = async (e) => {
    e.preventDefault();
    setSavingPlatform(true);
    try {
      await superApi.patch("/super/platform-settings", {
        ...platformForm,
        defaultSetupFee: Number(platformForm.defaultSetupFee || 12000),
        defaultGraceDays: Number(platformForm.defaultGraceDays ?? 5),
      });
      toast.success("Platform settings & trial reminder email saved");
    } catch (err) {
      toast.error(
        err.response?.data?.message || "Failed to save platform settings",
      );
    } finally {
      setSavingPlatform(false);
    }
  };

  const handleCreateTeamMember = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await superApi.post("/super/team", teamForm);
      toast.success(
        `Added ${teamForm.superRole} team member (${teamForm.email})`,
      );
      setTeamForm({ name: "", email: "", password: "", superRole: "SUPPORT" });
      loadSettingsAndTeam();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add team member");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleMemberActive = async (member) => {
    try {
      await superApi.patch(`/super/team/${member._id}`, {
        isActive: !member.isActive,
      });
      toast.success(`Updated ${member.email}`);
      loadSettingsAndTeam();
    } catch (err) {
      toast.error(err.response?.data?.message || "Update failed");
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <Card glow className="p-5 flex items-center gap-3">
        <Settings className="h-5 w-5 text-accent" />
        <div>
          <h1 className="text-lg font-extrabold text-white">
            Platform Settings, Trial Alerts &amp; Team
          </h1>
          <p className="text-xs text-zinc-400">
            Configure trial reminder alerts (patelherin15@gmail.com), setup fee,
            2FA &amp; HeryxStudio team roles
          </p>
        </div>
      </Card>

      {/* Platform Billing & Trial Alert Settings */}
      {isOwner && (
        <Card className="p-6 space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-accent" />
            <h2 className="text-base font-extrabold text-white">
              Platform Billing &amp; Trial Alert Settings
            </h2>
          </div>

          <form
            onSubmit={handleSavePlatformSettings}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
          >
            <Input
              label="Owner Trial & Renewal Alert Email *"
              type="email"
              required
              value={platformForm.ownerAlertEmail}
              onChange={(e) =>
                setPlatformForm((p) => ({
                  ...p,
                  ownerAlertEmail: e.target.value,
                }))
              }
            />
            <Input
              label="One-Time Setup Fee (INR)"
              type="number"
              value={platformForm.defaultSetupFee}
              onChange={(e) =>
                setPlatformForm((p) => ({
                  ...p,
                  defaultSetupFee: e.target.value,
                }))
              }
            />
            <Input
              label="Company Name"
              value={platformForm.companyName}
              onChange={(e) =>
                setPlatformForm((p) => ({ ...p, companyName: e.target.value }))
              }
            />
            <Input
              label="Support Email"
              value={platformForm.supportEmail}
              onChange={(e) =>
                setPlatformForm((p) => ({ ...p, supportEmail: e.target.value }))
              }
            />
            <Input
              label="UPI ID for Invoices"
              value={platformForm.upiId}
              onChange={(e) =>
                setPlatformForm((p) => ({ ...p, upiId: e.target.value }))
              }
            />
            <Input
              label="Grace Period (Days)"
              type="number"
              value={platformForm.defaultGraceDays}
              onChange={(e) =>
                setPlatformForm((p) => ({
                  ...p,
                  defaultGraceDays: e.target.value,
                }))
              }
            />
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" variant="primary" loading={savingPlatform}>
                <Save className="h-3.5 w-3.5" />
                Save Platform Settings
              </Button>
            </div>
          </form>
        </Card>
      )}

      <SuperTwoFactorSetupCard />

      {isOwner && (
        <Card className="p-6 space-y-5 text-xs">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-accent" />
            <h2 className="text-base font-extrabold text-white">
              Super Admin Team ({teamMembers.length})
            </h2>
          </div>

          <div className="space-y-2">
            {teamMembers.map((m) => (
              <div
                key={m._id}
                className="rounded-xl bg-surface-2 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="font-bold text-white">
                    {m.name} <span className="text-zinc-400">({m.email})</span>
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    2FA: {m.twoFactorEnabled ? "Enabled" : "Off"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="orange">{m.superRole || "OWNER"}</Badge>
                  <Badge tone={m.isActive ? "green" : "red"}>
                    {m.isActive ? "Active" : "Inactive"}
                  </Badge>
                  {m.email !== superUser?.email && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleToggleMemberActive(m)}
                    >
                      {m.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-border-subtle space-y-3">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-accent" />
              <h3 className="text-sm font-extrabold text-white">
                Invite New Team Member
              </h3>
            </div>
            <form
              onSubmit={handleCreateTeamMember}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
            >
              <Input
                label="Full Name *"
                required
                value={teamForm.name}
                onChange={(e) =>
                  setTeamForm((p) => ({ ...p, name: e.target.value }))
                }
              />
              <Input
                label="Work Email *"
                type="email"
                required
                value={teamForm.email}
                onChange={(e) =>
                  setTeamForm((p) => ({ ...p, email: e.target.value }))
                }
              />
              <Input
                label="Password (min 10 chars) *"
                type="password"
                minLength={10}
                required
                value={teamForm.password}
                onChange={(e) =>
                  setTeamForm((p) => ({ ...p, password: e.target.value }))
                }
              />
              <div className="space-y-1">
                <label className="block font-bold text-zinc-300">
                  Super Role
                </label>
                <select
                  value={teamForm.superRole}
                  onChange={(e) =>
                    setTeamForm((p) => ({ ...p, superRole: e.target.value }))
                  }
                  className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 font-bold text-white"
                >
                  <option value="SUPPORT">
                    SUPPORT (Read-only &amp; support view)
                  </option>
                  <option value="FINANCE">
                    FINANCE (Plans, billing &amp; suspend/reactivate)
                  </option>
                  <option value="OWNER">OWNER (Full platform control)</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex justify-end pt-1">
                <Button type="submit" variant="primary" loading={creating}>
                  Create Team Account
                </Button>
              </div>
            </form>
          </div>
        </Card>
      )}
    </div>
  );
}
