import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Lock, Eye, EyeOff, UtensilsCrossed, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import Footer from '../components/common/Footer';
import { Button, Card, Input } from '../components/ui';
import { useAuthStore } from '../store/useAuthStore';
import { getRoleHomePath } from '../utils/formatters';
import { unlockAudio } from '../utils/sound';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, isLoading } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    unlockAudio();

    if (!email.trim() || !password) {
      toast.error('Please enter your email and password.');
      return;
    }

    try {
      const user = await login(email.trim(), password);
      toast.success(`Welcome back, ${user.name}!`);
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (err) {
      const msg = err.response?.data?.message || 'Login failed. Check your credentials.';
      toast.error(msg);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-dotted-grid text-white relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[380px] w-[380px] rounded-full bg-accent/20 blur-[120px]"
      />

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10">
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="w-full max-w-md space-y-6"
        >
          <div className="text-center space-y-2">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 border border-accent/40 text-accent shadow-orange-glow">
              <UtensilsCrossed className="h-6 w-6" />
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight">
              <span className="text-white">Aapka</span>{' '}
              <span className="text-accent">waiter</span>
            </h1>
            <p className="text-xs text-zinc-400">
              Sign in with your hotel staff credentials to access your assigned workspace
            </p>
          </div>

          <Card glow className="p-6 sm:p-7">
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                id="email"
                label="Staff Email / Username"
                type="email"
                placeholder="you@yourhotel.in"
                icon={Mail}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />

              <Input
                id="password"
                label="Password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••••••"
                icon={Lock}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="text-zinc-400 hover:text-white transition cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                }
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isLoading}
                className="w-full mt-2"
              >
                Sign In to Dashboard
              </Button>
            </form>

            <div className="mt-5 pt-4 border-t border-border-subtle flex items-center justify-between text-xs text-zinc-400">
              <Link to="/" className="inline-flex items-center gap-1 hover:text-white transition">
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Home
              </Link>
              <Link to="/super/login" className="text-accent hover:underline font-semibold">
                Super Admin Console →
              </Link>
            </div>
          </Card>
        </motion.div>
      </main>

      <Footer />
    </div>
  );
}
