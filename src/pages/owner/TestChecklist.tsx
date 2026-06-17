import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  CheckCircle2, ExternalLink, RotateCcw, UtensilsCrossed, Users,
  Activity, Loader2, Volume2, VolumeX, Bug, Copy, ChevronDown,
} from 'lucide-react';
import { toast } from 'sonner';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { supabase } from '@/integrations/supabase/client';

type Step = {
  id: string;
  label: string;
  detail?: string;
  link?: { to: string; label: string; external?: boolean };
};

type LiveResult = {
  ok: boolean;
  message: string;
  loading?: boolean;
  debug?: {
    query: string;
    error?: any;
    data?: any;
    timestamp: string;
  };
};

type Section = {
  id: string;
  title: string;
  icon: React.ReactNode;
  description: string;
  steps: Step[];
  liveCheck?: {
    label: string;
    query: string;
    run: () => Promise<LiveResult>;
  };
};

const STORAGE_KEY = 'flavor_test_checklist_v1';
const SOUND_KEY = 'flavor_test_checklist_sound_v1';

// Web Audio beep on failure
const playBeep = () => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'square';
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
    setTimeout(() => ctx.close().catch(() => {}), 600);
  } catch { /* ignore */ }
};

const TestChecklist = () => {
  const { data: restaurant } = useOwnerRestaurant();
  const restaurantId = restaurant?.id;

  const [checked, setChecked] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
  });
  const [liveResults, setLiveResults] = useState<Record<string, LiveResult>>({});
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try { return localStorage.getItem(SOUND_KEY) === '1'; } catch { return false; }
  });
  const [openDebug, setOpenDebug] = useState<Record<string, boolean>>({});
  const lastFailureRef = useRef<Record<string, number>>({});

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(checked));
  }, [checked]);

  useEffect(() => {
    try { localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0'); } catch { /* ignore */ }
  }, [soundOn]);

  const toggle = (id: string) =>
    setChecked((prev) => ({ ...prev, [id]: !prev[id] }));

  const sections: Section[] = useMemo(
    () => [
      {
        id: 'menu',
        title: 'Menu',
        icon: <UtensilsCrossed className="w-5 h-5" />,
        description: 'Menu hub খুলে items, categories, addons load হচ্ছে কিনা দেখুন।',
        steps: [
          { id: 'menu-hub', label: 'Menu Hub open করুন', link: { to: '/owner/menu-hub', label: 'Menu Hub' } },
          { id: 'menu-tabs', label: 'Tabs (Menu / Tables / Recipes) switch করুন — প্রতিটা load হচ্ছে?' },
          {
            id: 'menu-customer',
            label: 'Customer-facing menu preview দেখুন',
            detail: 'Restaurant slug দিয়ে public menu খুলবে।',
            link: restaurant?.slug
              ? { to: `/r/${restaurant.slug}`, label: `Open /r/${restaurant.slug}`, external: true }
              : undefined,
          },
          { id: 'menu-add', label: 'একটা menu item add/edit করে save করুন — list update হচ্ছে?' },
        ],
        liveCheck: {
          label: 'Menu items count',
          query: `supabase.from('menu_items').select('*', { count: 'exact', head: true }).eq('restaurant_id', '${restaurantId ?? '<none>'}')`,
          run: async () => {
            const ts = new Date().toISOString();
            if (!restaurantId) {
              return { ok: false, message: 'Restaurant load হয়নি।', debug: { query: 'restaurantId missing', timestamp: ts } };
            }
            const { count, error, data } = await supabase
              .from('menu_items')
              .select('*', { count: 'exact', head: true })
              .eq('restaurant_id', restaurantId);
            if (error) {
              return {
                ok: false,
                message: `Error: ${error.message}`,
                debug: { query: `menu_items count for ${restaurantId}`, error, data, timestamp: ts },
              };
            }
            return {
              ok: (count ?? 0) > 0,
              message: `${count ?? 0} টি menu item পাওয়া গেছে।`,
              debug: (count ?? 0) > 0 ? undefined : { query: `menu_items count for ${restaurantId}`, data: { count }, timestamp: ts },
            };
          },
        },
      },
      {
        id: 'staff',
        title: 'Staff Section',
        icon: <Users className="w-5 h-5" />,
        description: 'Staff list load, add/edit, এবং staff login link verify করুন।',
        steps: [
          { id: 'staff-open', label: 'Staff page open করুন', link: { to: '/owner/staff', label: 'Staff' } },
          { id: 'staff-list', label: 'Staff list dekha jachhe ki na (empty হলেও error nei)' },
          { id: 'staff-add', label: 'নতুন একজন staff add করে দেখুন — list-এ আসছে?' },
          {
            id: 'staff-login',
            label: 'Staff login page accessible',
            detail: 'Staff তার slug দিয়ে login করতে পারবে।',
            link: restaurant?.slug
              ? { to: `/staff/login/${restaurant.slug}`, label: `Open /staff/login/${restaurant.slug}`, external: true }
              : undefined,
          },
        ],
        liveCheck: {
          label: 'Staff records count',
          query: `supabase.from('staff_members').select('*', { count: 'exact', head: true }).eq('restaurant_id', '${restaurantId ?? '<none>'}')`,
          run: async () => {
            const ts = new Date().toISOString();
            if (!restaurantId) {
              return { ok: false, message: 'Restaurant load হয়নি।', debug: { query: 'restaurantId missing', timestamp: ts } };
            }
            const { count, error } = await supabase
              .from('staff_members')
              .select('*', { count: 'exact', head: true })
              .eq('restaurant_id', restaurantId);
            if (error) {
              return {
                ok: false,
                message: `Error: ${error.message}`,
                debug: { query: `staff_members count for ${restaurantId}`, error, timestamp: ts },
              };
            }
            return { ok: true, message: `${count ?? 0} জন staff database-এ আছে।` };
          },
        },
      },
    ],
    [restaurant?.slug, restaurantId]
  );

  const allSteps = sections.flatMap((s) => s.steps.map((st) => st.id));
  const doneCount = allSteps.filter((id) => checked[id]).length;
  const progress = allSteps.length ? Math.round((doneCount / allSteps.length) * 100) : 0;

  const handleFailure = (sectionId: string, sectionTitle: string, message: string) => {
    // Throttle: don't fire same section more than once per 1.5s
    const now = Date.now();
    if (now - (lastFailureRef.current[sectionId] || 0) < 1500) return;
    lastFailureRef.current[sectionId] = now;

    toast.error(`⚠️ ${sectionTitle}`, { description: message });
    setOpenDebug((p) => ({ ...p, [sectionId]: true }));
    if (soundOn) playBeep();
  };

  const runCheck = async (section: Section) => {
    if (!section.liveCheck) return;
    setLiveResults((prev) => ({ ...prev, [section.id]: { ok: false, message: '...', loading: true } }));
    try {
      const r = await section.liveCheck.run();
      setLiveResults((prev) => ({ ...prev, [section.id]: r }));
      if (!r.ok) handleFailure(section.id, section.title, r.message);
    } catch (e: any) {
      const ts = new Date().toISOString();
      const result: LiveResult = {
        ok: false,
        message: e?.message || 'Failed',
        debug: { query: section.liveCheck.query, error: { message: e?.message, stack: e?.stack }, timestamp: ts },
      };
      setLiveResults((prev) => ({ ...prev, [section.id]: result }));
      handleFailure(section.id, section.title, result.message);
    }
  };

  const runAll = async () => {
    for (const s of sections) {
      if (s.liveCheck) await runCheck(s);
    }
  };

  const reset = () => {
    setChecked({});
    setLiveResults({});
    setOpenDebug({});
  };

  const copyDebug = async (sectionId: string, debug: NonNullable<LiveResult['debug']>) => {
    const text = JSON.stringify(debug, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Debug details copied');
    } catch {
      toast.error('Copy failed');
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-xl md:text-2xl font-extrabold flex items-center gap-2">
            <Activity className="w-5 h-5 md:w-6 md:h-6 text-primary" /> End-User Test Checklist
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            প্রতিটা section এক এক করে যাচাই করুন। লিঙ্কে ক্লিক করে page খুলুন, item-গুলো tick দিন।
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <Button variant="outline" size="sm" onClick={runAll} className="gap-1 flex-1 sm:flex-none">
            <Activity className="w-4 h-4" /> Run all
          </Button>
          <Button variant="ghost" size="sm" onClick={reset} className="gap-1">
            <RotateCcw className="w-4 h-4" /> Reset
          </Button>
        </div>
      </div>

      {/* Sound toggle */}
      <Card className="p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {soundOn ? <Volume2 className="w-4 h-4 text-primary shrink-0" /> : <VolumeX className="w-4 h-4 text-muted-foreground shrink-0" />}
          <div className="min-w-0">
            <p className="text-sm font-semibold">🔔 Failure হলে sound</p>
            <p className="text-[11px] text-muted-foreground">⚠️ এলে short beep + toast দেখাবে।</p>
          </div>
        </div>
        <Switch checked={soundOn} onCheckedChange={setSoundOn} />
      </Card>

      <Card className="p-4">
        <div className="flex items-center justify-between mb-2 text-sm font-semibold">
          <span>Overall progress</span>
          <span className="text-primary">{doneCount} / {allSteps.length} ({progress}%)</span>
        </div>
        <Progress value={progress} />
      </Card>

      {sections.map((section) => {
        const sectionDone = section.steps.filter((s) => checked[s.id]).length;
        const live = liveResults[section.id];
        const debugOpen = !!openDebug[section.id];
        return (
          <Card key={section.id} className="p-4 md:p-5">
            <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
              <div className="flex items-start gap-3 min-w-0">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary shrink-0">
                  {section.icon}
                </span>
                <div className="min-w-0">
                  <h2 className="font-bold text-lg">{section.title}</h2>
                  <p className="text-xs text-muted-foreground">{section.description}</p>
                </div>
              </div>
              <Badge variant="outline" className="font-bold shrink-0">
                {sectionDone} / {section.steps.length}
              </Badge>
            </div>

            {section.liveCheck && (
              <div className="mb-3 rounded-lg border border-border bg-muted/30">
                <div className="p-3 flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs min-w-0 flex-1">
                    <div className="font-semibold mb-0.5">🔌 {section.liveCheck.label}</div>
                    {live ? (
                      live.loading ? (
                        <span className="text-muted-foreground flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" /> Checking…
                        </span>
                      ) : (
                        <span className={live.ok ? 'text-green-600 dark:text-green-400 break-words' : 'text-destructive break-words'}>
                          {live.ok ? '✅ ' : '⚠️ '} {live.message}
                        </span>
                      )
                    ) : (
                      <span className="text-muted-foreground">এখনও run হয়নি।</span>
                    )}
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => runCheck(section)} className="shrink-0">
                    Run check
                  </Button>
                </div>

                {live && !live.ok && live.debug && (
                  <Collapsible open={debugOpen} onOpenChange={(o) => setOpenDebug((p) => ({ ...p, [section.id]: o }))}>
                    <CollapsibleTrigger asChild>
                      <button className="w-full px-3 py-2 border-t border-border flex items-center justify-between text-xs font-semibold text-destructive hover:bg-destructive/5 transition-colors">
                        <span className="flex items-center gap-1.5">
                          <Bug className="w-3.5 h-3.5" /> 🔍 Debug details
                        </span>
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${debugOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <div className="px-3 py-3 border-t border-border bg-background/60 space-y-2 text-[11px]">
                        <div>
                          <p className="font-bold text-muted-foreground mb-0.5">Query / endpoint</p>
                          <pre className="bg-muted/50 p-2 rounded overflow-x-auto text-[10px] whitespace-pre-wrap break-all">{live.debug.query}</pre>
                        </div>
                        {live.debug.error && (
                          <div>
                            <p className="font-bold text-muted-foreground mb-0.5">Error</p>
                            <pre className="bg-destructive/10 text-destructive p-2 rounded overflow-x-auto text-[10px] whitespace-pre-wrap break-all">
{JSON.stringify(live.debug.error, null, 2)}
                            </pre>
                          </div>
                        )}
                        {live.debug.data !== undefined && (
                          <div>
                            <p className="font-bold text-muted-foreground mb-0.5">Returned data</p>
                            <pre className="bg-muted/50 p-2 rounded overflow-x-auto text-[10px] whitespace-pre-wrap break-all">
{JSON.stringify(live.debug.data, null, 2)}
                            </pre>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <p className="text-muted-foreground">⏱ {new Date(live.debug.timestamp).toLocaleString()}</p>
                          <Button size="sm" variant="outline" onClick={() => copyDebug(section.id, live.debug!)} className="h-7 gap-1 text-[11px]">
                            <Copy className="w-3 h-3" /> Copy
                          </Button>
                        </div>
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </div>
            )}

            <ol className="space-y-2">
              {section.steps.map((step, i) => {
                const isDone = !!checked[step.id];
                return (
                  <li
                    key={step.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                      isDone ? 'bg-primary/5 border-primary/30' : 'border-border hover:bg-muted/30'
                    }`}
                  >
                    <Checkbox
                      checked={isDone}
                      onCheckedChange={() => toggle(step.id)}
                      className="mt-0.5"
                      id={step.id}
                    />
                    <div className="flex-1 min-w-0">
                      <label
                        htmlFor={step.id}
                        className={`text-sm font-semibold cursor-pointer block ${isDone ? 'line-through text-muted-foreground' : ''}`}
                      >
                        <span className="text-muted-foreground mr-1">{i + 1}.</span> {step.label}
                      </label>
                      {step.detail && (
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{step.detail}</p>
                      )}
                      {step.link && (
                        <div className="mt-2">
                          {step.link.external ? (
                            <a
                              href={step.link.to}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline break-all"
                            >
                              {step.link.label} <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <Link
                              to={step.link.to}
                              className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                            >
                              {step.link.label} <ExternalLink className="w-3 h-3 shrink-0" />
                            </Link>
                          )}
                        </div>
                      )}
                    </div>
                    {isDone && <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />}
                  </li>
                );
              })}
            </ol>
          </Card>
        );
      })}

      <Card className="p-4 bg-muted/30 border-dashed">
        <p className="text-xs text-muted-foreground leading-relaxed">
          💡 <span className="font-bold">Tip:</span> Progress localStorage-এ save হয়। Failure হলে toast + (sound on থাকলে) beep + debug panel auto খুলবে।
          Debug details copy করে report-এ paste করতে পারবেন।
        </p>
      </Card>
    </div>
  );
};

export default TestChecklist;
