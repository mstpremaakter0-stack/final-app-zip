import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Props {
  className?: string;
  variant?: 'compact' | 'full';
}

export const LanguageToggle = forwardRef<HTMLButtonElement, Props>(({ className, variant = 'compact' }, ref) => {
  const { i18n } = useTranslation();
  const current = i18n.language?.startsWith('bn') ? 'bn' : 'en';

  const toggle = () => {
    const next = current === 'en' ? 'bn' : 'en';
    i18n.changeLanguage(next);
    localStorage.setItem('flavor_lang', next);
  };

  return (
    <button
      ref={ref}
      onClick={toggle}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-border hover:bg-secondary transition-colors',
        className
      )}
      title={current === 'en' ? 'Switch to Bangla' : 'Switch to English'}
      aria-label="Toggle language"
    >
      <Languages className="w-3.5 h-3.5" />
      {variant === 'full' && <span>{current === 'en' ? 'English' : 'বাংলা'}</span>}
      {variant === 'compact' && <span>{current === 'en' ? 'বাং' : 'EN'}</span>}
    </button>
  );
});
LanguageToggle.displayName = 'LanguageToggle';
