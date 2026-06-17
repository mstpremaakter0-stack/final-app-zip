import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const PickupLanding = () => {
  const { code } = useParams<{ slug: string; code: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  useEffect(() => {
    const target = `/owner/orders?pickup=${encodeURIComponent(code || '')}`;
    navigate(target, { replace: true });
  }, [code, navigate]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-2 px-4 text-center">
      <h1 className="text-xl font-extrabold">{t('pickup.title')}</h1>
      <p className="text-sm text-muted-foreground">{t('pickup.ready')}</p>
      <p className="text-xs text-muted-foreground mt-2">{t('pickup.code')}: <span className="font-mono font-bold">{code}</span> — {t('pickup.redirecting')}</p>
    </div>
  );
};

export default PickupLanding;
