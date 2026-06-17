import MorePageShell from './MorePageShell';
import { useEngagementSettings, useMyGreenActions } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Leaf, Sparkles } from 'lucide-react';
import { getCustomerAccount } from '@/lib/customerAccount';

export default function GreenAccount() {
  const { data: s } = useEngagementSettings();
  const acc = getCustomerAccount();
  const { data: actions } = useMyGreenActions(acc?.phone || null);

  const totalPoints = (actions || []).reduce((sum: number, a: any) => sum + a.points_awarded, 0);

  return (
    <MorePageShell title={s?.green_label || 'গ্রিন অ্যাকাউন্ট'}>
      <Card className="p-6 bg-gradient-to-br from-green-500 to-emerald-600 text-white text-center mb-3">
        <Leaf className="w-12 h-12 mx-auto mb-2" />
        <p className="text-sm opacity-90">আপনার Green পয়েন্ট</p>
        <p className="text-4xl font-bold">{totalPoints}</p>
        <p className="text-xs opacity-80 mt-1">{(actions || []).length} টি eco-friendly action</p>
      </Card>

      <Card className="p-4 mb-3">
        <h3 className="font-bold text-sm flex items-center gap-2"><Sparkles className="w-4 h-4 text-green-600" />কিভাবে পাবেন</h3>
        <ul className="text-xs text-muted-foreground mt-2 space-y-1">
          <li>✓ অর্ডারে প্লাস্টিক চামচ না নিলে — +{s?.green_points_per_skip || 5} পয়েন্ট</li>
          <li>✓ টিস্যু না নিলে — +{s?.green_points_per_skip || 5} পয়েন্ট</li>
          <li>✓ Cutlery skip করলে — +{s?.green_points_per_skip || 5} পয়েন্ট</li>
        </ul>
        <p className="text-xs italic text-green-700 mt-3">{s?.green_description}</p>
      </Card>

      <Card className="p-4">
        <h3 className="font-bold text-sm">আপনার ইতিহাস</h3>
        {(actions || []).length === 0 ? (
          <p className="text-xs text-muted-foreground mt-2">এখনো কোন action নেই। চেকআউটের সময় plastic/tissue skip করুন।</p>
        ) : (
          <div className="mt-2 space-y-2">
            {actions!.map((a: any) => (
              <div key={a.id} className="flex items-center justify-between text-xs border-b pb-1">
                <span>{a.action_type.replace(/_/g, ' ')}</span>
                <span className="font-bold text-green-600">+{a.points_awarded}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </MorePageShell>
  );
}
