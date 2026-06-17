import { useEffect, useState } from 'react';
import { useParams, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';

/**
 * Entry point for /r/:slug — picks the lowest-numbered available table
 * (so deletion of Table 1 doesn't break the link). Falls back to /preorder
 * if no tables exist but pre-order is enabled, else shows a friendly 404.
 */
const RestaurantEntry = () => {
  const { t } = useTranslation();
  const { slug } = useParams<{ slug: string }>();
  const [target, setTarget] = useState<string | null | 'notfound'>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!slug) { setTarget('notfound'); return; }
      const { data: r } = await (supabase as any).from('restaurants_public')
        .select('id, preorder_enabled').eq('slug', slug).maybeSingle();
      if (cancelled) return;
      if (!r) { setTarget('notfound'); return; }

      const { data: tables } = await supabase.from('restaurant_tables')
        .select('table_number').eq('restaurant_id', r.id)
        .order('table_number', { ascending: true }).limit(1);
      if (cancelled) return;

      const firstTable = tables?.[0]?.table_number;
      if (firstTable !== undefined && firstTable !== null) {
        setTarget(`/r/${slug}/t/${firstTable}`);
      } else if (r.preorder_enabled) {
        setTarget(`/r/${slug}/preorder`);
      } else {
        setTarget('notfound');
      }
    })();
    return () => { cancelled = true; };
  }, [slug]);

  if (target === null) {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground">
        {t('entry.loading')}
      </div>
    );
  }
  if (target === 'notfound') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-3 text-center">
        <p className="text-2xl font-extrabold">{t('entry.notFound')}</p>
        <p className="text-sm text-muted-foreground">{t('entry.notSetup')}</p>
      </div>
    );
  }
  return <Navigate to={target} replace />;
};

export default RestaurantEntry;
