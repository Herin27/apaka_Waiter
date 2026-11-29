import { useState } from 'react';
import { ShieldCheck, KeyRound, Copy, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { superApi, useSuperAuthStore } from '../store/useSuperAuthStore';
import { Button, Card, Badge } from '../components/ui';

export default function SuperTwoFactorSetupCard() {
  const { superUser, fetchSuperMe } = useSuperAuthStore();
  const [qrData, setQrData] = useState(null);
  const [code, setCode] = useState('');
  const [backupCodes, setBackupCodes] = useState([]);
  const [loadingInit, setLoadingInit] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);

  const handleStartSetup = async () => {
    setLoadingInit(true);
    try {
      const res = await superApi.post('/super/auth/2fa/enable');
      setQrData(res.data.data);
      toast.success('Scan the QR code in Google Authenticator or Authy');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to initialize 2FA');
    } finally {
      setLoadingInit(false);
    }
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    setVerifying(true);
    try {
      const res = await superApi.post('/super/auth/2fa/verify', { code: code.trim() });
      setBackupCodes(res.data.data.backupCodes || []);
      setQrData(null);
      setCode('');
      await fetchSuperMe();
      toast.success('Two-factor authentication activated!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid 2FA code');
    } finally {
      setVerifying(false);
    }
  };

  const copyBackupCodes = () => {
    navigator.clipboard.writeText(backupCodes.join('\n'));
    setCopiedAll(true);
    toast.success('Backup codes copied to clipboard');
    setTimeout(() => setCopiedAll(false), 2500);
  };

  return (
    <Card className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-accent" />
          <div>
            <h2 className="text-base font-extrabold text-white">Two-Factor Authentication (TOTP)</h2>
            <p className="text-xs text-zinc-400">
              Protect HeryxStudio super admin access with an authenticator app &amp; backup codes
            </p>
          </div>
        </div>
        <Badge tone={superUser?.twoFactorEnabled ? 'green' : 'amber'}>
          {superUser?.twoFactorEnabled ? '2FA Enabled' : '2FA Not Enabled'}
        </Badge>
      </div>

      {!qrData && (
        <Button
          variant={superUser?.twoFactorEnabled ? 'secondary' : 'primary'}
          size="sm"
          loading={loadingInit}
          onClick={handleStartSetup}
        >
          <KeyRound className="h-4 w-4" />
          {superUser?.twoFactorEnabled ? 'Reconfigure Authenticator' : 'Enable 2FA Now'}
        </Button>
      )}

      {qrData && (
        <div className="rounded-2xl bg-surface-2 border border-border-subtle p-4 space-y-4">
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <img
              src={qrData.qrDataUrl}
              alt="2FA Authenticator QR Code"
              className="h-40 w-40 rounded-xl bg-white p-2"
            />
            <div className="space-y-2 text-xs">
              <p className="font-bold text-white">Scan with Authenticator App</p>
              <p className="text-zinc-400">
                Manual key: <code className="text-accent font-mono">{qrData.secret}</code>
              </p>
              <form onSubmit={handleVerifyCode} className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="h-10 rounded-xl bg-surface-1 border border-border-subtle px-3 text-xs font-mono text-white"
                  required
                />
                <Button type="submit" size="sm" loading={verifying}>
                  Verify &amp; Activate
                </Button>
              </form>
            </div>
          </div>
        </div>
      )}

      {backupCodes.length > 0 && (
        <div className="rounded-2xl bg-surface-2 border border-accent/40 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold text-accent uppercase tracking-wider">
              One-Time Backup Codes (Store Offline)
            </p>
            <Button size="sm" variant="secondary" onClick={copyBackupCodes}>
              {copiedAll ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedAll ? 'Copied' : 'Copy All'}
            </Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {backupCodes.map((bCode) => (
              <div
                key={bCode}
                className="rounded-lg bg-surface-1 border border-border-subtle px-3 py-2 text-center font-mono text-xs font-bold text-white"
              >
                {bCode}
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
