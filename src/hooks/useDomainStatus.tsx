import { useQuery } from '@tanstack/react-query';

const LOVABLE_IP = '185.158.133.1';

export type DomainStatus = 'idle' | 'checking' | 'active' | 'pending' | 'failed';

interface DomainStatusResult {
  status: DomainStatus;
  resolvedIps: string[];
  message: string;
}

/**
 * Check a custom domain's DNS A record using Cloudflare's public DoH API.
 * - active: A record resolves to LOVABLE_IP
 * - pending: A record exists but points elsewhere (DNS not propagated yet, or wrong record)
 * - failed: no A record / domain doesn't resolve
 */
export const useDomainStatus = (domain: string | null | undefined) => {
  const cleanDomain = (domain || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^www\./, '');

  return useQuery<DomainStatusResult>({
    queryKey: ['domain-status', cleanDomain],
    enabled: !!cleanDomain && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanDomain),
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async () => {
      try {
        const res = await fetch(
          `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(cleanDomain)}&type=A`,
          { headers: { Accept: 'application/dns-json' } },
        );
        if (!res.ok) throw new Error(`DNS query failed (${res.status})`);
        const data = await res.json();
        const ips: string[] = (data.Answer || [])
          .filter((a: { type: number }) => a.type === 1)
          .map((a: { data: string }) => a.data);

        if (ips.length === 0) {
          return {
            status: 'failed' as DomainStatus,
            resolvedIps: [],
            message: 'কোন A record পাওয়া যায়নি — DNS এ A record add করুন।',
          };
        }
        if (ips.includes(LOVABLE_IP)) {
          return {
            status: 'active' as DomainStatus,
            resolvedIps: ips,
            message: 'Domain সঠিক ভাবে point করছে ✅',
          };
        }
        return {
          status: 'pending' as DomainStatus,
          resolvedIps: ips,
          message: `Domain অন্য IP তে point করছে (${ips.join(', ')})। ${LOVABLE_IP} এ point করুন।`,
        };
      } catch (e) {
        return {
          status: 'failed' as DomainStatus,
          resolvedIps: [],
          message: (e as Error).message || 'DNS check ব্যর্থ',
        };
      }
    },
  });
};
