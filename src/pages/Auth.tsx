import { forwardRef, useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from '@/hooks/use-toast';
import { PolicyAgreementNote } from '@/components/PolicyAgreementNote';
import { LanguageToggle } from '@/components/LanguageToggle';
import { Mail, Lock, User, Phone, MapPin, Store, ShieldQuestion, Sparkles, ArrowLeft, KeyRound } from 'lucide-react';

const AuthImpl = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useTranslation();

  useEffect(() => {
    const prevTitle = document.title;
    const prevDesc = document.head.querySelector('meta[name="description"]')?.getAttribute('content') || '';
    document.title = 'Sign in — Flavor';
    const desc = document.head.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute('content', 'Sign in or create a Flavor account to manage your restaurant, kitchen or rider workflow.');
    return () => { document.title = prevTitle; if (desc) desc.setAttribute('content', prevDesc); };
  }, []);


  const SECURITY_QUESTIONS = useMemo(() => [
    t('auth.secQ1'),
    t('auth.secQ2'),
    t('auth.secQ3'),
    t('auth.secQ4'),
    t('auth.secQ5'),
  ], [t]);

  // Sign in
  const [siEmail, setSiEmail] = useState('');
  const [siPassword, setSiPassword] = useState('');
  const [remember, setRemember] = useState(true);

  // Sign up
  const [suEmail, setSuEmail] = useState('');
  const [suPassword, setSuPassword] = useState('');
  const [restaurantName, setRestaurantName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [securityQ, setSecurityQ] = useState(SECURITY_QUESTIONS[0]);
  const [securityA, setSecurityA] = useState('');

  const [loading, setLoading] = useState(false);

  // Forgot password dialog
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotMode, setForgotMode] = useState<'choose' | 'email' | 'question'>('choose');
  const [forgotEmail, setForgotEmail] = useState('');
  const [foundQuestion, setFoundQuestion] = useState('');
  const [forgotAnswer, setForgotAnswer] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);

  useEffect(() => {
    if (user) navigate('/owner/dashboard', { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    const saved = localStorage.getItem('flavor_remember_email');
    if (saved) setSiEmail(saved);
  }, []);

  // Keep selected security question in sync if language changes
  useEffect(() => {
    setSecurityQ((prev) => SECURITY_QUESTIONS.includes(prev) ? prev : SECURITY_QUESTIONS[0]);
  }, [SECURITY_QUESTIONS]);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (suPassword.length < 8) {
      toast({ title: t('auth.passwordTooShort'), description: t('auth.passwordTooShortDesc'), variant: 'destructive' });
      return;
    }
    if (!ownerName.trim() || !phone.trim() || !restaurantName.trim()) {
      toast({ title: t('auth.incompleteInfo'), description: t('auth.incompleteInfoDesc'), variant: 'destructive' });
      return;
    }
    if (!securityA.trim()) {
      toast({ title: t('auth.giveSecurityAnswer'), description: t('auth.giveSecurityAnswerDesc'), variant: 'destructive' });
      return;
    }

    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: suEmail,
      password: suPassword,
      options: {
        emailRedirectTo: `${window.location.origin}/owner/dashboard`,
        data: { restaurant_name: restaurantName },
      },
    });

    if (error || !data.user) {
      setLoading(false);
      toast({ title: t('auth.signupFailed'), description: error?.message ?? 'Try again', variant: 'destructive' });
      return;
    }

    const userId = data.user.id;

    await supabase.from('owner_profiles').insert({
      user_id: userId,
      owner_name: ownerName.trim(),
      phone: phone.trim(),
      city: city.trim() || null,
      area: area.trim() || null,
      full_address: address.trim() || null,
    });

    // Also create a restaurant application so Super Admin can review/approve
    const { error: appErr } = await supabase.from('restaurant_applications').insert({
      owner_name: ownerName.trim(),
      phone: phone.trim(),
      email: suEmail,
      restaurant_name: restaurantName.trim(),
      address: [address, area, city].filter(Boolean).join(', ') || 'N/A',
      status: 'pending',
    });
    if (appErr) console.warn('Restaurant application insert failed:', appErr.message);

    const { error: sqError } = await supabase.rpc('save_owner_security_question' as never, {
      _email: suEmail,
      _question: securityQ,
      _answer: securityA.trim(),
    } as never);

    if (sqError) {
      console.warn('Security question save failed:', sqError.message);
    }

    setLoading(false);
    toast({ title: t('auth.accountCreated'), description: t('auth.accountCreatedDesc') });
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: siEmail, password: siPassword });
    setLoading(false);
    if (error) {
      toast({ title: t('auth.loginFailed'), description: error.message, variant: 'destructive' });
      return;
    }
    if (remember) localStorage.setItem('flavor_remember_email', siEmail);
    else localStorage.removeItem('flavor_remember_email');
  };

  const sendResetEmail = async () => {
    setForgotBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setForgotBusy(false);
    if (error) {
      toast({ title: t('auth.resetLinkFailed'), description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: t('auth.resetLinkSent'), description: t('auth.resetLinkSentDesc') });
    setForgotOpen(false);
  };

  const lookupQuestion = async () => {
    setForgotBusy(true);
    const { data, error } = await supabase.rpc('get_security_question_by_email', { _email: forgotEmail });
    setForgotBusy(false);
    if (error || !data) {
      toast({ title: t('auth.notFound'), description: t('auth.noQuestionSet'), variant: 'destructive' });
      return;
    }
    setFoundQuestion(data as string);
  };

  const verifyAnswer = async () => {
    setForgotBusy(true);
    const { data: ok1 } = await supabase.rpc('verify_security_answer', {
      _email: forgotEmail,
      _answer: forgotAnswer.trim().toLowerCase(),
    });
    setForgotBusy(false);
    if (ok1) {
      const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        toast({ title: t('auth.resetLinkFailed'), description: error.message, variant: 'destructive' });
        return;
      }
      toast({ title: t('auth.verifySuccess'), description: t('auth.verifySuccessDesc') });
      setForgotOpen(false);
    } else {
      toast({ title: t('auth.wrongAnswer'), description: t('auth.tryAgain'), variant: 'destructive' });
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-background">
      <div className="absolute inset-0 -z-10">
        <div className="absolute -top-20 -left-20 w-96 h-96 bg-primary/20 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -bottom-20 -right-20 w-96 h-96 bg-accent/20 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        <div className="absolute top-1/3 right-1/4 w-64 h-64 bg-primary/10 rounded-full blur-3xl" />
      </div>

      <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10">
        <Link to="/" className="absolute top-6 left-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="w-4 h-4" /> {t('auth.home')}
        </Link>

        <div className="absolute top-6 right-6">
          <LanguageToggle variant="full" />
        </div>

        <div className="text-center mb-6 animate-fade-in">
          <h1 className="text-5xl font-extrabold tracking-tight mb-2 bg-gradient-to-br from-foreground to-foreground/60 bg-clip-text text-transparent">
            Flavor<span className="text-primary">!</span>
          </h1>
          <p className="text-muted-foreground text-sm flex items-center justify-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            {t('auth.portalTagline')}
          </p>
        </div>

        <div
          className="w-full max-w-md bg-card/80 backdrop-blur-xl border border-border rounded-3xl p-6 shadow-2xl animate-scale-in"
          style={{
            transformStyle: 'preserve-3d',
            boxShadow: '0 25px 50px -12px hsl(var(--primary) / 0.25), 0 0 0 1px hsl(var(--border))',
          }}
        >
          <Tabs defaultValue="signin">
            <TabsList className="grid grid-cols-2 w-full mb-5 h-11">
              <TabsTrigger value="signin" className="font-semibold">{t('auth.signIn')}</TabsTrigger>
              <TabsTrigger value="signup" className="font-semibold">{t('auth.signUp')}</TabsTrigger>
            </TabsList>

            <TabsContent value="signin">
              <form onSubmit={handleSignIn} className="space-y-3">
                <div>
                  <Label className="flex items-center gap-1.5 mb-1.5"><Mail className="w-3.5 h-3.5" /> {t('auth.email')}</Label>
                  <Input type="email" required value={siEmail} onChange={(e) => setSiEmail(e.target.value)} placeholder="you@restaurant.com" className="h-11" />
                </div>
                <div>
                  <Label className="flex items-center gap-1.5 mb-1.5"><Lock className="w-3.5 h-3.5" /> {t('auth.password')}</Label>
                  <Input type="password" required value={siPassword} onChange={(e) => setSiPassword(e.target.value)} placeholder="••••••••" className="h-11" />
                </div>

                <div className="flex items-center justify-between text-sm pt-1">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Checkbox checked={remember} onCheckedChange={(c) => setRemember(!!c)} />
                    <span>{t('auth.rememberMe')}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => { setForgotOpen(true); setForgotMode('choose'); setForgotEmail(siEmail); setFoundQuestion(''); setForgotAnswer(''); }}
                    className="text-primary hover:underline font-medium"
                  >
                    {t('auth.forgotPassword')}
                  </button>
                </div>

                <Button type="submit" className="w-full h-12 rounded-xl font-bold text-base mt-2" disabled={loading}>
                  {loading ? t('auth.signingIn') : t('auth.signInCta')}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup">
              <form onSubmit={handleSignUp} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="flex items-center gap-1.5 mb-1.5"><User className="w-3.5 h-3.5" /> {t('auth.ownerName')}</Label>
                    <Input required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder={t('auth.ownerNamePh')} className="h-10" />
                  </div>
                  <div>
                    <Label className="flex items-center gap-1.5 mb-1.5"><Phone className="w-3.5 h-3.5" /> {t('auth.phone')}</Label>
                    <Input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+880 1XXX-XXXXXX" className="h-10" />
                  </div>
                </div>

                <div>
                  <Label className="flex items-center gap-1.5 mb-1.5"><Store className="w-3.5 h-3.5" /> {t('auth.restaurantName')}</Label>
                  <Input required value={restaurantName} onChange={(e) => setRestaurantName(e.target.value)} placeholder={t('auth.restaurantNamePh')} className="h-10" />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="mb-1.5">{t('auth.city')}</Label>
                    <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder={t('auth.cityPh')} className="h-10" />
                  </div>
                  <div>
                    <Label className="mb-1.5">{t('auth.area')}</Label>
                    <Input value={area} onChange={(e) => setArea(e.target.value)} placeholder={t('auth.areaPh')} className="h-10" />
                  </div>
                </div>

                <div>
                  <Label className="flex items-center gap-1.5 mb-1.5"><MapPin className="w-3.5 h-3.5" /> {t('auth.fullAddress')}</Label>
                  <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t('auth.fullAddressPh')} className="h-10" />
                </div>

                <div>
                  <Label className="flex items-center gap-1.5 mb-1.5"><Mail className="w-3.5 h-3.5" /> {t('auth.email')}</Label>
                  <Input type="email" required value={suEmail} onChange={(e) => setSuEmail(e.target.value)} placeholder="you@restaurant.com" className="h-10" />
                </div>

                <div>
                  <Label className="flex items-center gap-1.5 mb-1.5"><Lock className="w-3.5 h-3.5" /> {t('auth.passwordMin')}</Label>
                  <Input type="password" required minLength={8} value={suPassword} onChange={(e) => setSuPassword(e.target.value)} placeholder={t('auth.passwordPh')} className="h-10" />
                </div>

                <div className="border-t border-border/50 pt-3 mt-1">
                  <Label className="flex items-center gap-1.5 mb-1.5 text-primary"><ShieldQuestion className="w-3.5 h-3.5" /> {t('auth.securityQuestion')}</Label>
                  <Select value={securityQ} onValueChange={setSecurityQ}>
                    <SelectTrigger className="h-10"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SECURITY_QUESTIONS.map((q) => <SelectItem key={q} value={q}>{q}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Input
                    value={securityA}
                    onChange={(e) => setSecurityA(e.target.value)}
                    placeholder={t('auth.securityAnswerPh')}
                    className="h-10 mt-2"
                    required
                  />
                </div>

                <Button type="submit" className="w-full h-12 rounded-xl font-bold text-base mt-2" disabled={loading}>
                  {loading ? t('auth.creatingRestaurant') : t('auth.createRestaurant')}
                </Button>
                <PolicyAgreementNote action={t('auth.policyAction')} className="text-center pt-1" />
              </form>
            </TabsContent>
          </Tabs>
        </div>

        <p className="mt-6 text-xs text-muted-foreground text-center max-w-md">
          {t('auth.encryptedNote')}
        </p>
      </div>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-primary" /> {t('auth.passwordReset')}
            </DialogTitle>
            <DialogDescription>
              {forgotMode === 'choose' && t('auth.chooseResetMethod')}
              {forgotMode === 'email' && t('auth.emailResetDesc')}
              {forgotMode === 'question' && t('auth.questionResetDesc')}
            </DialogDescription>
          </DialogHeader>

          {forgotMode === 'choose' && (
            <div className="space-y-2">
              <Button onClick={() => setForgotMode('email')} className="w-full h-12 justify-start gap-3" variant="outline">
                <Mail className="w-4 h-4" /> {t('auth.sendResetLink')}
              </Button>
              <Button onClick={() => setForgotMode('question')} className="w-full h-12 justify-start gap-3" variant="outline">
                <ShieldQuestion className="w-4 h-4" /> {t('auth.resetByQuestion')}
              </Button>
            </div>
          )}

          {forgotMode === 'email' && (
            <div className="space-y-3">
              <div>
                <Label>{t('auth.email')}</Label>
                <Input type="email" value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} placeholder="your@email.com" />
              </div>
              <Button onClick={sendResetEmail} className="w-full" disabled={forgotBusy || !forgotEmail}>
                {forgotBusy ? t('auth.sending') : t('auth.sendResetBtn')}
              </Button>
              <button onClick={() => setForgotMode('choose')} className="text-xs text-muted-foreground hover:text-foreground w-full text-center">{t('auth.otherMethod')}</button>
            </div>
          )}

          {forgotMode === 'question' && (
            <div className="space-y-3">
              <div>
                <Label>{t('auth.email')}</Label>
                <Input type="email" value={forgotEmail} onChange={(e) => { setForgotEmail(e.target.value); setFoundQuestion(''); }} placeholder="your@email.com" />
              </div>
              {!foundQuestion ? (
                <Button onClick={lookupQuestion} className="w-full" disabled={forgotBusy || !forgotEmail}>
                  {forgotBusy ? t('auth.verifying') : t('auth.lookupQuestion')}
                </Button>
              ) : (
                <>
                  <div className="bg-muted/50 rounded-lg p-3 text-sm font-medium">
                    {foundQuestion}
                  </div>
                  <Input value={forgotAnswer} onChange={(e) => setForgotAnswer(e.target.value)} placeholder={t('auth.yourAnswerPh')} />
                  <Button onClick={verifyAnswer} className="w-full" disabled={forgotBusy || !forgotAnswer}>
                    {forgotBusy ? t('auth.verifying') : t('auth.verifyAnswer')}
                  </Button>
                </>
              )}
              <button onClick={() => setForgotMode('choose')} className="text-xs text-muted-foreground hover:text-foreground w-full text-center">{t('auth.otherMethod')}</button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};


const Auth = forwardRef<unknown>((_props, _ref) => <AuthImpl />);
Auth.displayName = 'Auth';

export default Auth;
