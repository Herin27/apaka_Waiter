import { useUIStore } from '../../store/useUIStore';

export default function LanguageSwitcher() {
  const { language, setLanguage } = useUIStore();
  return (
    <div className="fixed bottom-20 left-3 z-40 flex overflow-hidden rounded-full border border-accent/60 bg-zinc-900 text-sm font-bold shadow-lg print:hidden">
      {[['gu', 'ગુજ'], ['hi', 'हिं'], ['en', 'EN']].map(([code, label]) => (
        <button key={code} type="button" onClick={() => setLanguage(code)} className={`px-3 py-2 ${language === code ? 'bg-accent text-white' : 'text-zinc-300'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
