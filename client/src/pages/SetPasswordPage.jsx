import { useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/axios';
import { Button } from '../components/ui';

const box = 'w-full rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-white';

export default function SetPasswordPage() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [done, setDone] = useState(false);

  const save = async () => {
    if (password.length < 10) return toast.error('Use at least 10 characters');
    if (password !== again) return toast.error('The two passwords are not the same');
    try {
      await api.post('/auth/set-password', { token, password });
      setDone(true);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Could not save');
    }
    return undefined;
  };

  return (
    <div className="mx-auto max-w-sm space-y-3 p-6 text-white">
      <h1 className="text-xl font-black">Set your password</h1>
      {done ? (
        <p>Password saved. You can sign in now. <a className="text-accent" href="/login">Hotel login</a> · <a className="text-accent" href="/super/login">Super admin login</a></p>
      ) : (
        <>
          <input className={box} type="password" autoComplete="new-password" placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <input className={box} type="password" autoComplete="new-password" placeholder="Type it again" value={again} onChange={(e) => setAgain(e.target.value)} />
          <Button variant="primary" className="w-full" onClick={save}>Save password</Button>
        </>
      )}
    </div>
  );
}
