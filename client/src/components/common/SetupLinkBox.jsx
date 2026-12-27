import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { superApi } from '../../store/useSuperAuthStore';
import { Button } from '../ui';

// Shows the one-time link whenever the server creates one
export default function SetupLinkBox() {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    const id = superApi.interceptors.response.use((res) => {
      if (res.data?.data?.setupLink) setInfo(res.data.data.setupLink);
      return res;
    });
    return () => superApi.interceptors.response.eject(id);
  }, []);
  if (!info) return null;
  return (
    <div className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-w-xl space-y-2 rounded-2xl border border-accent bg-zinc-900 p-4 text-sm text-white shadow-2xl">
      <p className="font-bold">Password link for {info.email} (works once, 24 hours)</p>
      <p>{info.emailed ? 'It was emailed. You can also share it yourself.' : 'Email is not set up, so send this link to the person yourself.'}</p>
      <input readOnly className="w-full rounded bg-zinc-800 p-2 text-xs" value={info.link} onFocus={(e) => e.target.select()} />
      <div className="flex gap-2">
        <Button size="sm" variant="primary" onClick={() => navigator.clipboard.writeText(info.link).then(() => toast.success('Copied'))}>Copy link</Button>
        <Button size="sm" onClick={() => setInfo(null)}>Close</Button>
      </div>
    </div>
  );
}
