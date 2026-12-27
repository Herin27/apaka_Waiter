import { TeamList } from '../components/common/SuperMore';
import { useState } from 'react';
import { UserPlus, Settings } from 'lucide-react';
import toast from 'react-hot-toast';
import { superApi, useSuperAuthStore } from '../store/useSuperAuthStore';
import { Button, Card, Input } from '../components/ui';
import SuperTwoFactorSetupCard from './SuperTwoFactorSetupCard';

export default function SuperSettingsPage() {
  const superUser = useSuperAuthStore((s) => s.superUser);
  const isOwner = (superUser?.superRole || 'OWNER') === 'OWNER';

  const [teamForm, setTeamForm] = useState({
    name: '',
    email: '',
    password: '',
    superRole: 'SUPPORT',
  });
  const [creating, setCreating] = useState(false);

  const handleCreateTeamMember = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await superApi.post('/super/team', teamForm);
      toast.success(`Added ${teamForm.superRole} team member (${teamForm.email})`);
      setTeamForm({ name: '', email: '', password: '', superRole: 'SUPPORT' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add team member');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <Card glow className="p-5 flex items-center gap-3">
        <Settings className="h-5 w-5 text-accent" />
        <div>
          <h1 className="text-lg font-extrabold text-white">Control Center Security &amp; Team</h1>
          <p className="text-xs text-zinc-400">
            Configure TOTP 2FA, backup codes, and HeryxStudio team roles
          </p>
        </div>
      </Card>

      <SuperTwoFactorSetupCard />

      {isOwner && (
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-accent" />
            <h2 className="text-base font-extrabold text-white">Invite Super Admin Team Member</h2>
          </div>

          <form onSubmit={handleCreateTeamMember} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Full Name *"
              required
              value={teamForm.name}
              onChange={(e) => setTeamForm((p) => ({ ...p, name: e.target.value }))}
            />
            <Input
              label="Work Email *"
              type="email"
              required
              value={teamForm.email}
              onChange={(e) => setTeamForm((p) => ({ ...p, email: e.target.value }))}
            />
            <Input
              label="Password (min 10 chars) *"
              type="password"
              minLength={10}
              required
              value={teamForm.password}
              onChange={(e) => setTeamForm((p) => ({ ...p, password: e.target.value }))}
            />
            <div className="space-y-1">
              <label className="block text-xs font-bold text-zinc-300">Super Role</label>
              <select
                value={teamForm.superRole}
                onChange={(e) => setTeamForm((p) => ({ ...p, superRole: e.target.value }))}
                className="w-full h-10 rounded-xl bg-surface-2 border border-border-subtle px-3 text-xs font-bold text-white"
              >
                <option value="SUPPORT">SUPPORT (Read-only &amp; support view)</option>
                <option value="FINANCE">FINANCE (Plans, billing &amp; suspend/reactivate)</option>
                <option value="OWNER">OWNER (Full platform control)</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex justify-end pt-1">
              <Button type="submit" variant="primary" loading={creating}>
                Create Team Account
              </Button>
            </div>
          </form>
        </Card>
      )}
      {isOwner && <TeamList />}
    </div>
  );
}
