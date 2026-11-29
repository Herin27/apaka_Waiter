import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, KeyRound, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { superApi, useSuperAuthStore } from '../store/useSuperAuthStore';
import { Button, Card, Input, Badge } from '../components/ui';

export default function SuperLoginPage() {
  const navigate = useNavigate();
  const setSession = useSuperAuthStore((s) => s.setSession);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needs2FA, setNeeds2FA] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await superApi.post('/super/auth/login', {
        email: email.trim(),
        password,
        ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
      });

      const payload = res.data.data;

      if (payload.requires2FA) {
        setNeeds2FA(true);
        toast('Enter your 6-digit authenticator code or 1-time backup code.');
        return;
      }

      if (payload.requires2FASetup && payload.tempToken) {
        localStorage.setItem('aw_super_token', payload.tempToken);
        setSession({ token: payload.tempToken, user: payload.user });
        toast('2FA setup is mandatory. Configure your authenticator app.');
        navigate('/dashboard/super/settings', { replace: true });
        return;
      }

      setSession({ token: payload.token, user: payload.user });
      toast.success(`Welcome back, ${payload.user.name}`);
      navigate('/dashboard/super', { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Super admin authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-dotted-grid text-white flex items-center justify-center p-6">
      <Card glow className="max-w-md w-full p-7 space-y-6">
        <div className="space-y-2 text-center">
          <Badge tone="orange">
            <ShieldCheck className="h-3.5 w-3.5" />
            HeryxStudio Control Center
          </Badge>
          <h1 className="text-2xl font-extrabold text-white">
            Super Admin <span className="text-accent">Console</span>
          </h1>
          <p className="text-xs text-zinc-400">
            Platform governance, tenant lifecycle, billing &amp; audited support access
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <Input
            label="Super Admin Email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@heryxstudio.in"
          />

          <Input
            label="Password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
          />

          {needs2FA && (
            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-accent">
                <KeyRound className="h-3.5 w-3.5" />
                6-Digit 2FA Code or Backup Code
              </label>
              <input
                type="text"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456 or ABCD-1234"
                className="w-full h-11 rounded-xl bg-surface-2 border border-accent/50 px-3.5 text-sm font-mono text-white tracking-widest focus:outline-none"
                autoFocus
              />
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            className="w-full"
          >
            <Lock className="h-4 w-4" />
            {needs2FA ? 'Verify & Sign In' : 'Sign In to Control Center'}
          </Button>
        </form>

        <div className="pt-2 border-t border-border-subtle text-center text-[11px] text-zinc-500 flex items-center justify-center gap-1.5">
          <Sparkles className="h-3 w-3 text-accent" />
          <span>Designed &amp; Developed by HeryxStudio</span>
        </div>
      </Card>
    </div>
  );
}
