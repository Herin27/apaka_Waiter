import i18n from '../../i18n';
import { useUIStore } from '../../store/useUIStore';

export default function LanguageSwitcher({ inline = false }) {
  const { language, setLanguage } = useUIStore();
  return (
    <div className={`${inline ? '' : 'lang-float fixed bottom-20 left-3 z-40 shadow-lg'} flex shrink-0 overflow-hidden rounded-full border border-accent/60 bg-zinc-900 text-xs font-bold print:hidden`}>
      {[['gu', 'ગુજ'], ['hi', 'हिं'], ['en', 'EN']].map(([code, label]) => (
        <button key={code} type="button" onClick={() => { setLanguage(code); i18n.changeLanguage(code); }} className={`px-2 py-2 sm:px-3 ${language === code ? 'bg-accent text-white' : 'text-zinc-300'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
