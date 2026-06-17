import { useGreenActionsAdmin } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Leaf, Loader2 } from 'lucide-react';

const ACTION_LABEL: Record<string, string> = {
  no_plastic: 'প্লাস্টিক চামচ নয়',
  no_tissue: 'টিস্যু নয়',
  no_cutlery: 'অতিরিক্ত কাটলারি নয়',
};

export default function AdminGreenActions() {
  const { data, isLoading } = useGreenActionsAdmin();
  const totalPoints = (data || []).reduce((sum: number, item: any) => sum + Number(item.points_awarded || 0), 0);
  const uniquePhones = new Set((data || []).map((item: any) => item.phone)).size;

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Leaf className="w-6 h-6 text-green-600" />গ্রিন অ্যাকাউন্ট</h1>
        <p className="text-sm text-muted-foreground">মোট {totalPoints.toLocaleString()} পয়েন্ট · {uniquePhones} জন কাস্টমার</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Eco actions</p><p className="text-2xl font-bold">{(data || []).length}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Green points</p><p className="text-2xl font-bold">{totalPoints}</p></Card>
      </div>

      {isLoading && <Loader2 className="w-6 h-6 animate-spin" />}
      {data?.length === 0 && <p className="text-sm text-muted-foreground">এখনো কোন green action নেই</p>}
      {data?.map((item: any) => (
        <Card key={item.id} className="p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-bold text-sm truncate">{ACTION_LABEL[item.action_type] || item.action_type}</p>
            <p className="text-xs text-muted-foreground font-mono">{item.phone}</p>
            {item.order_id && <p className="text-xs text-muted-foreground">Order: {item.order_id}</p>}
          </div>
          <Badge className="bg-green-100 text-green-800 shrink-0">+{item.points_awarded} পয়েন্ট</Badge>
        </Card>
      ))}
    </div>
  );
}
