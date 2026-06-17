import { useEffect, useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useAuth } from '@/hooks/useAuth';
import { useRestaurantByHost, detectHostContext } from '@/hooks/useRestaurantByHost';
import { LanguageToggle } from '@/components/LanguageToggle';
import {
  Store, ChefHat, QrCode, BarChart3, Smartphone, Bell, ShieldCheck, Sparkles, Star,
  Check, Users, TrendingUp, Zap, ArrowRight, MessageCircle, MapPin, Mail, Phone,
} from 'lucide-react';

const Landing = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useTranslation();
  const ctx = detectHostContext(typeof window !== 'undefined' ? window.location.hostname : '');
  const { data: hostRestaurant, isLoading: hostLoading } = useRestaurantByHost();
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    const onScroll = () => setScrollY(window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const features = [
    { icon: QrCode, title: t('landing.feat1Title'), desc: t('landing.feat1Desc'), color: 'from-pink-500 to-rose-500' },
    { icon: ChefHat, title: t('landing.feat2Title'), desc: t('landing.feat2Desc'), color: 'from-orange-500 to-amber-500' },
    { icon: BarChart3, title: t('landing.feat3Title'), desc: t('landing.feat3Desc'), color: 'from-blue-500 to-cyan-500' },
    { icon: Bell, title: t('landing.feat4Title'), desc: t('landing.feat4Desc'), color: 'from-purple-500 to-fuchsia-500' },
    { icon: Smartphone, title: t('landing.feat5Title'), desc: t('landing.feat5Desc'), color: 'from-emerald-500 to-teal-500' },
    { icon: ShieldCheck, title: t('landing.feat6Title'), desc: t('landing.feat6Desc'), color: 'from-indigo-500 to-violet-500' },
  ];

  const testimonials = [
    { name: t('landing.test1Name'), role: t('landing.test1Role'), text: t('landing.test1Text'), stars: 5 },
    { name: t('landing.test2Name'), role: t('landing.test2Role'), text: t('landing.test2Text'), stars: 5 },
    { name: t('landing.test3Name'), role: t('landing.test3Role'), text: t('landing.test3Text'), stars: 5 },
  ];

  const stats = [
    { num: t('landing.stat1Num'), label: t('landing.stat1Label') },
    { num: t('landing.stat2Num'), label: t('landing.stat2Label') },
    { num: t('landing.stat3Num'), label: t('landing.stat3Label') },
    { num: t('landing.stat4Num'), label: t('landing.stat4Label') },
  ];

  const faqs = [
    { q: t('landing.faq1Q'), a: t('landing.faq1A') },
    { q: t('landing.faq2Q'), a: t('landing.faq2A') },
    { q: t('landing.faq3Q'), a: t('landing.faq3A') },
    { q: t('landing.faq4Q'), a: t('landing.faq4A') },
    { q: t('landing.faq5Q'), a: t('landing.faq5A') },
    { q: t('landing.faq6Q'), a: t('landing.faq6A') },
  ];

  const pricing = [
    { name: t('landing.free'), price: '৳0', desc: t('landing.freeDesc'), features: [t('landing.freeF1'), t('landing.freeF2'), t('landing.freeF3'), t('landing.freeF4')], cta: t('landing.freeCta'), highlight: false },
    { name: t('landing.pro'), price: '৳1,000', desc: t('landing.proDesc'), features: [t('landing.proF1'), t('landing.proF2'), t('landing.proF3'), t('landing.proF4'), t('landing.proF5'), t('landing.proF6')], cta: t('landing.proCta'), highlight: true },
    { name: t('landing.ent'), price: 'Custom', desc: t('landing.entDesc'), features: [t('landing.entF1'), t('landing.entF2'), t('landing.entF3'), t('landing.entF4'), t('landing.entF5')], cta: t('landing.entCta'), highlight: false },
  ];

  useEffect(() => {
    const existing = document.getElementById('faq-jsonld');
    if (existing) existing.remove();
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'faq-jsonld';
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
    document.head.appendChild(script);
    return () => { script.remove(); };
  }, [faqs]);

  if (ctx.type !== 'none') {
    if (hostLoading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">{t('landing.loading')}</div>;
    if (hostRestaurant) return <Navigate to={`/r/${hostRestaurant.slug}/t/1`} replace />;
  }

  return (
    <div className="min-h-screen bg-background overflow-x-hidden">

      {/* NAV */}
      <nav className="sticky top-0 z-50 backdrop-blur-xl bg-background/70 border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="font-extrabold text-2xl tracking-tight">
            Flavor<span className="text-primary">!</span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm font-medium">
            <a href="#features" className="hover:text-primary transition-colors">{t('landing.navFeatures')}</a>
            <a href="#testimonials" className="hover:text-primary transition-colors">{t('landing.navReviews')}</a>
            <a href="#pricing" className="hover:text-primary transition-colors">{t('landing.navPricing')}</a>
            <a href="#faq" className="hover:text-primary transition-colors">{t('landing.navFaq')}</a>
          </div>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            {user ? (
              <Button onClick={() => navigate('/owner/dashboard')} size="sm" className="rounded-full font-bold">{t('landing.dashboard')}</Button>
            ) : (
              <>
                <Button onClick={() => navigate('/auth')} variant="ghost" size="sm" className="hidden sm:inline-flex">{t('landing.signIn')}</Button>
                <Button onClick={() => navigate('/auth')} size="sm" className="rounded-full font-bold">{t('landing.getStarted')}</Button>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="relative min-h-[90vh] flex items-center justify-center px-4 py-20 overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-primary/30 rounded-full blur-3xl" style={{ transform: `translate3d(0, ${scrollY * 0.3}px, 0)` }} />
          <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-accent/20 rounded-full blur-3xl" style={{ transform: `translate3d(0, ${scrollY * -0.2}px, 0)` }} />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent_0%,hsl(var(--background))_70%)]" />
        </div>

        <div className="max-w-5xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-sm font-semibold text-primary mb-6 animate-fade-in">
            <Sparkles className="w-4 h-4" /> {t('landing.heroBadge')}
          </div>

          <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6 animate-fade-in" style={{ transform: `perspective(1000px) rotateX(${Math.min(scrollY * 0.02, 8)}deg)` }}>
            {t('landing.heroTitle1')} <br />
            <span className="bg-gradient-to-r from-primary via-pink-500 to-orange-500 bg-clip-text text-transparent">
              {t('landing.heroTitle2')}
            </span>
          </h1>

          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto mb-8 animate-fade-in whitespace-pre-line">
            {t('landing.heroSubtitle')}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-12 animate-fade-in">
            <Button onClick={() => navigate('/auth')} size="lg" className="h-14 px-8 rounded-full text-base font-bold gap-2 shadow-2xl shadow-primary/30 hover:scale-105 transition-transform">
              {t('landing.ctaStartFree')} <ArrowRight className="w-5 h-5" />
            </Button>
            <Button onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })} variant="outline" size="lg" className="h-14 px-8 rounded-full text-base font-bold">
              {t('landing.ctaSeeHow')}
            </Button>
          </div>

          <div className="relative max-w-3xl mx-auto" style={{ transform: `perspective(1500px) rotateX(${20 - Math.min(scrollY * 0.03, 20)}deg)`, transformStyle: 'preserve-3d' }}>
            <div className="bg-gradient-to-br from-card to-card/50 border border-border rounded-3xl shadow-2xl p-6 backdrop-blur-xl">
              <div className="grid grid-cols-3 gap-3 mb-3">
                {[
                  { icon: TrendingUp, label: t('landing.statToday'), value: '৳42,500', color: 'text-emerald-500' },
                  { icon: Users, label: t('landing.statCustomers'), value: '127', color: 'text-blue-500' },
                  { icon: Star, label: t('landing.statRating'), value: '4.8 ★', color: 'text-yellow-500' },
                ].map((s, i) => (
                  <div key={i} className="bg-background/50 rounded-2xl p-4 border border-border/50">
                    <s.icon className={`w-5 h-5 mb-2 ${s.color}`} />
                    <div className="text-xs text-muted-foreground">{s.label}</div>
                    <div className="font-bold text-lg">{s.value}</div>
                  </div>
                ))}
              </div>
              <div className="bg-background/50 rounded-2xl p-4 border border-border/50 h-32 flex items-end gap-1.5">
                {[40, 65, 50, 80, 70, 95, 85, 60, 75, 90, 100, 88].map((h, i) => (
                  <div key={i} className="flex-1 bg-gradient-to-t from-primary to-primary/30 rounded-t" style={{ height: `${h}%` }} />
                ))}
              </div>
            </div>
            <div className="absolute -top-4 -right-4 bg-card border border-border rounded-2xl p-3 shadow-xl flex items-center gap-2 animate-pulse">
              <div className="w-2 h-2 bg-emerald-500 rounded-full" />
              <span className="text-xs font-bold">{t('landing.newOrder')}</span>
            </div>
          </div>
        </div>
      </section>

      {/* STATS */}
      <section className="py-16 bg-gradient-to-b from-background to-muted/30">
        <div className="max-w-6xl mx-auto px-4 grid grid-cols-2 md:grid-cols-4 gap-6">
          {stats.map((s, i) => (
            <div key={i} className="text-center">
              <div className="text-4xl md:text-5xl font-extrabold bg-gradient-to-br from-primary to-pink-500 bg-clip-text text-transparent">{s.num}</div>
              <div className="text-sm text-muted-foreground mt-1">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="py-24 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <div className="inline-block px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold mb-3">{t('landing.featuresLabel')}</div>
            <h2 className="text-4xl md:text-5xl font-extrabold mb-3">{t('landing.featuresTitle')}</h2>
            <p className="text-muted-foreground text-lg">{t('landing.featuresSubtitle')}</p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f, i) => (
              <Card key={i} className="p-6 border-border/50 hover:border-primary/50 transition-all hover:-translate-y-1 hover:shadow-xl group cursor-pointer" style={{ transformStyle: 'preserve-3d' }}>
                <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${f.color} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-lg`}>
                  <f.icon className="w-6 h-6 text-white" />
                </div>
                <h3 className="font-bold text-lg mb-2">{f.title}</h3>
                <p className="text-sm text-muted-foreground">{f.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section id="testimonials" className="py-24 px-4 bg-muted/20">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <div className="inline-block px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold mb-3">{t('landing.testimonialsLabel')}</div>
            <h2 className="text-4xl md:text-5xl font-extrabold mb-3">{t('landing.testimonialsTitle')}</h2>
            <p className="text-muted-foreground text-lg">{t('landing.testimonialsSubtitle')}</p>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {testimonials.map((tm, i) => (
              <Card key={i} className="p-6 border-border/50 hover:shadow-xl transition-shadow">
                <div className="flex gap-0.5 mb-3">
                  {Array.from({ length: tm.stars }).map((_, j) => (
                    <Star key={j} className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                  ))}
                </div>
                <p className="text-sm leading-relaxed mb-4 italic">"{tm.text}"</p>
                <div className="flex items-center gap-3 pt-3 border-t border-border/50">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-pink-500 flex items-center justify-center text-white font-bold">
                    {tm.name[0]}
                  </div>
                  <div>
                    <div className="font-bold text-sm">{tm.name}</div>
                    <div className="text-xs text-muted-foreground">{tm.role}</div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing" className="py-24 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <div className="inline-block px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold mb-3">{t('landing.pricingLabel')}</div>
            <h2 className="text-4xl md:text-5xl font-extrabold mb-3">{t('landing.pricingTitle')}</h2>
            <p className="text-muted-foreground text-lg">{t('landing.pricingSubtitle')}</p>
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            {pricing.map((p, i) => (
              <Card key={i} className={`p-7 relative ${p.highlight ? 'border-primary border-2 shadow-2xl shadow-primary/20 md:-translate-y-4' : 'border-border/50'}`}>
                {p.highlight && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground text-xs font-bold px-4 py-1 rounded-full">
                    {t('landing.popular')}
                  </div>
                )}
                <div className="font-bold text-lg mb-1">{p.name}</div>
                <p className="text-xs text-muted-foreground mb-4">{p.desc}</p>
                <div className="mb-5">
                  <span className="text-4xl font-extrabold">{p.price}</span>
                  {p.price !== 'Custom' && <span className="text-muted-foreground text-sm">{t('landing.perMonth')}</span>}
                </div>
                <ul className="space-y-2 mb-6">
                  {p.features.map((f, j) => (
                    <li key={j} className="flex items-start gap-2 text-sm">
                      <Check className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <Button onClick={() => navigate('/auth')} className="w-full rounded-xl font-bold" variant={p.highlight ? 'default' : 'outline'}>
                  {p.cta}
                </Button>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* AGENCY */}
      <section className="py-20 px-4 bg-gradient-to-br from-primary/5 to-accent/5">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-block px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold mb-3">{t('landing.agencyLabel')}</div>
          <h2 className="text-3xl md:text-4xl font-extrabold mb-4">{t('landing.agencyTitle')}</h2>
          <p className="text-muted-foreground text-lg mb-8 max-w-2xl mx-auto">{t('landing.agencyDesc')}</p>
          <div className="grid md:grid-cols-3 gap-4 max-w-3xl mx-auto">
            <div className="bg-card border border-border rounded-2xl p-5">
              <Zap className="w-7 h-7 text-primary mx-auto mb-2" />
              <div className="font-bold">{t('landing.ag1')}</div>
              <div className="text-xs text-muted-foreground mt-1">{t('landing.ag1Sub')}</div>
            </div>
            <div className="bg-card border border-border rounded-2xl p-5">
              <Users className="w-7 h-7 text-primary mx-auto mb-2" />
              <div className="font-bold">{t('landing.ag2')}</div>
              <div className="text-xs text-muted-foreground mt-1">{t('landing.ag2Sub')}</div>
            </div>
            <div className="bg-card border border-border rounded-2xl p-5">
              <ShieldCheck className="w-7 h-7 text-primary mx-auto mb-2" />
              <div className="font-bold">{t('landing.ag3')}</div>
              <div className="text-xs text-muted-foreground mt-1">{t('landing.ag3Sub')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-24 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <div className="inline-block px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold mb-3">{t('landing.faqLabel')}</div>
            <h2 className="text-4xl md:text-5xl font-extrabold mb-3">{t('landing.faqHeading')}</h2>
            <p className="text-muted-foreground text-lg">{t('landing.faqHeadingSub')}</p>
          </div>
          <Accordion type="single" collapsible className="space-y-3">
            {faqs.map((f, i) => (
              <AccordionItem key={i} value={`q-${i}`} className="bg-card border border-border rounded-2xl px-5">
                <AccordionTrigger className="font-semibold text-left hover:no-underline">{f.q}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground">{f.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 px-4">
        <div className="max-w-4xl mx-auto bg-gradient-to-br from-primary to-pink-500 rounded-3xl p-12 text-center text-primary-foreground shadow-2xl shadow-primary/30">
          <h2 className="text-3xl md:text-4xl font-extrabold mb-3">{t('landing.ctaTitle')}</h2>
          <p className="text-primary-foreground/90 text-lg mb-6">{t('landing.ctaSub')}</p>
          <Button onClick={() => navigate('/auth')} size="lg" variant="secondary" className="h-14 px-8 rounded-full text-base font-bold gap-2 shadow-xl">
            {t('landing.ctaBtn')} <ArrowRight className="w-5 h-5" />
          </Button>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-border bg-muted/20 py-12 px-4">
        <div className="max-w-6xl mx-auto grid md:grid-cols-4 gap-8">
          <div>
            <div className="font-extrabold text-2xl mb-3">Flavor<span className="text-primary">!</span></div>
            <p className="text-sm text-muted-foreground">{t('landing.footerTagline')}</p>
          </div>
          <div>
            <div className="font-bold text-sm mb-3">{t('landing.footerProduct')}</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><a href="#features" className="hover:text-primary">{t('landing.navFeatures')}</a></li>
              <li><a href="#pricing" className="hover:text-primary">{t('landing.navPricing')}</a></li>
              <li><a href="#faq" className="hover:text-primary">{t('landing.navFaq')}</a></li>
            </ul>
          </div>
          <div>
            <div className="font-bold text-sm mb-3">{t('landing.footerCompany')}</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>Pixels Agency</li>
              <li>{t('landing.footerPrivacy')}</li>
              <li>{t('landing.footerTos')}</li>
            </ul>
          </div>
          <div>
            <div className="font-bold text-sm mb-3">{t('landing.footerContact')}</div>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex items-center gap-2"><Mail className="w-3.5 h-3.5" /> hello@flavor.bd</li>
              <li className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" /> +880 1XXX-XXXXXX</li>
              <li className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5" /> {t('landing.footerCity')}</li>
            </ul>
          </div>
        </div>
        <div className="max-w-6xl mx-auto border-t border-border/50 mt-10 pt-6 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} Flavor! by Pixels Agency. {t('landing.footerRights')}
        </div>
      </footer>
    </div>
  );
};

export default Landing;
