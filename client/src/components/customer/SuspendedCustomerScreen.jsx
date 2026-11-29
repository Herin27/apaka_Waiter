import { Utensils } from 'lucide-react';
import { Card } from '../ui';

export default function SuspendedCustomerScreen({ message }) {
  return (
    <div className="min-h-screen bg-bg-primary text-white flex flex-col items-center justify-center p-6">
      <Card glow className="max-w-md w-full p-7 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 text-accent border border-accent/35">
          <Utensils className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-extrabold text-white">Ordering Temporarily Unavailable</h1>
        <p className="text-xs text-zinc-300 leading-relaxed">
          {message ||
            'Online ordering is temporarily unavailable. Please ask the staff to take your order.'}
        </p>
        <p className="text-[11px] text-zinc-500 pt-2">
          Designed &amp; Developed by HeryxStudio
        </p>
      </Card>
    </div>
  );
}
