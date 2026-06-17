import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { LanguageToggle } from '@/components/LanguageToggle';
import { Lock, KeyRound } from 'lucide-react';

const ResetPassword = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => { if (data.session) setReady(true); });
    return () => subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) {
      toast({ title: t('reset.tooShort'), description: t('reset.tooShortDesc'), variant: 'destructive' });
      return;
    }
    if (pw !== pw2) {
      toast({ title: t('reset.noMatch'), description: t('reset.noMatchDesc'), variant: 'destructive' });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) {
      toast({ title: t('reset.failed'), description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: t('reset.changed'), description: t('reset.changedDesc') });
    navigate('/owner/dashboard', { replace: true });
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-background flex items-center justify-center px-4">
      <div className="absolute inset-0 -z-10">
        <div className="absolute -top-20 -left-20 w-96 h-96 bg-primary/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-20 -right-20 w-96 h-96 bg-accent/20 rounded-full blur-3xl" />
      </div>

      <div className="absolute top-6 right-6">
        <LanguageToggle variant="full" />
      </div>

      <div className="w-full max-w-md bg-card/80 backdrop-blur-xl border border-border rounded-3xl p-6 shadow-2xl">
        <div className="text-center mb-5">
          <div className="inline-flex w-14 h-14 rounded-2xl bg-primary/10 items-center justify-center mb-3">
            <KeyRound className="w-7 h-7 text-primary" />
          </div>
          <h1 className="text-2xl font-extrabold">{t('reset.title')}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t('reset.subtitle')}</p>
        </div>

        {!ready ? (
          <p className="text-center text-sm text-muted-foreground py-8">
            {t('reset.verifying')}
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label className="flex items-center gap-1.5 mb-1.5"><Lock className="w-3.5 h-3.5" /> {t('reset.newPassword')}</Label>
              <Input type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" className="h-11" />
            </div>
            <div>
              <Label className="flex items-center gap-1.5 mb-1.5"><Lock className="w-3.5 h-3.5" /> {t('reset.confirmPassword')}</Label>
              <Input type="password" required minLength={8} value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="••••••••" className="h-11" />
            </div>
            <Button type="submit" className="w-full h-12 rounded-xl font-bold mt-2" disabled={busy}>
              {busy ? t('reset.saving') : t('reset.updateBtn')}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ResetPassword;
