import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useFeatureMatrix, useSetMatrixCell, ColumnKey } from "@/hooks/useFeatureMatrix";
import { Loader2, Sparkles } from "lucide-react";
import AutoVerifyAuditCard from "@/components/admin/AutoVerifyAuditCard";

const COLUMNS: { key: ColumnKey; label: string; hint: string }[] = [
  { key: "free", label: "Free", hint: "Subscription · Free tier" },
  { key: "pro", label: "Pro", hint: "Subscription · Pro tier" },
  { key: "platinum", label: "Platinum", hint: "Subscription · Platinum tier" },
  { key: "credit", label: "Credit", hint: "Credit balance mode (default)" },
];

const AdminFeatures = () => {
  const { data: rows, isLoading } = useFeatureMatrix();
  const setCell = useSetMatrixCell();

  if (isLoading) {
    return <div className="p-8 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-5xl">
      <div className="flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-primary" />
        <h1 className="text-2xl font-bold">Feature Matrix</h1>
      </div>
      <p className="text-sm text-muted-foreground">
        Global default per billing mode/tier. Per-restaurant override Admin → Restaurants page e kora jabe.
      </p>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/50">
              <tr>
                <th className="text-left p-3 font-semibold">Feature</th>
                {COLUMNS.map(c => (
                  <th key={c.key} className="p-3 font-semibold text-center min-w-[110px]">
                    <div>{c.label}</div>
                    <div className="text-[10px] font-normal text-muted-foreground">{c.hint}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows?.map(r => (
                <tr key={r.feature_key} className="border-t border-border">
                  <td className="p-3">
                    <div className="font-medium">{r.label}</div>
                    {r.description && <div className="text-xs text-muted-foreground">{r.description}</div>}
                  </td>
                  {COLUMNS.map(c => {
                    const value = (r as any)[`${c.key}_enabled`] as boolean;
                    return (
                      <td key={c.key} className="p-3 text-center">
                        <Switch
                          checked={value}
                          disabled={setCell.isPending}
                          onCheckedChange={(v) =>
                            setCell.mutate({ feature: r.feature_key, column: c.key, enabled: v })
                          }
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <AutoVerifyAuditCard />

      <p className="text-xs text-muted-foreground">
        💡 <b>Credit mode</b> = default sob ON. Specific restaurant er jonno kichu off korte chaile Admin → Restaurants → ekta restaurant select kore "Features" button chap dao.
      </p>
    </div>
  );
};

export default AdminFeatures;
