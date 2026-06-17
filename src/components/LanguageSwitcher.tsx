import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Languages } from 'lucide-react';

interface Props {
  variant?: 'ghost' | 'outline';
  size?: 'sm' | 'icon' | 'default';
  compact?: boolean;
}

export default function LanguageSwitcher({ variant = 'ghost', size = 'sm', compact = false }: Props) {
  const { i18n } = useTranslation();
  const isBn = i18n.language === 'bn';
  const toggle = () => {
    const next = isBn ? 'en' : 'bn';
    i18n.changeLanguage(next);
    try { localStorage.setItem('flavor_lang', next); } catch {}
    document.documentElement.lang = next;
  };
  return (
    <Button variant={variant} size={size} onClick={toggle} className="gap-1" title="Language / ভাষা">
      <Languages className="h-4 w-4" />
      {!compact && <span className="text-xs font-bold">{isBn ? 'EN' : 'বাং'}</span>}
    </Button>
  );
}
