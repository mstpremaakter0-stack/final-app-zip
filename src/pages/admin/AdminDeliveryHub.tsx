import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Bike, Info } from "lucide-react";
import AdminDeliveryPricing from "./AdminDeliveryPricing";
import AdminSurchargeSettings from "./AdminSurchargeSettings";
import AdminEntryPricing from "./AdminEntryPricing";

export default function AdminDeliveryHub() {
  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <Bike className="w-6 h-6 text-primary" />
        <div>
          <h1 className="text-2xl font-extrabold">Delivery & Pricing Hub</h1>
          <p className="text-sm text-muted-foreground">
            সব delivery charge সেটিং এক জায়গায় — KM tier, surcharge, dynamic pricing।
          </p>
        </div>
      </div>

      <Tabs defaultValue="tiers" className="w-full">
        <TabsList className="grid grid-cols-2 md:grid-cols-4 w-full h-auto">
          <TabsTrigger value="tiers">KM Tiers</TabsTrigger>
          <TabsTrigger value="surcharges">Surcharges & Min Fee</TabsTrigger>
          <TabsTrigger value="dynamic">Dynamic Pricing</TabsTrigger>
          <TabsTrigger value="info">Owner Override</TabsTrigger>
        </TabsList>

        <TabsContent value="tiers" className="mt-4">
          <AdminDeliveryPricing />
        </TabsContent>

        <TabsContent value="surcharges" className="mt-4">
          <AdminSurchargeSettings />
        </TabsContent>

        <TabsContent value="dynamic" className="mt-4">
          <AdminEntryPricing />
        </TabsContent>

        <TabsContent value="info" className="mt-4">
          <Card>
            <CardContent className="p-6 space-y-4 text-sm">
              <div className="flex items-center gap-2 font-bold text-base">
                <Info className="w-4 h-4 text-primary" />
                Owner Override & Final Fee Formula
              </div>
              <p>
                প্রতিটা restaurant owner চাইলে নিজের <code className="px-1 bg-muted rounded">online_delivery_fee_per_km</code> সেট করতে পারে
                (Owner Dashboard → <b>Online Delivery</b> পেজ থেকে)।
              </p>
              <div className="bg-muted/40 p-3 rounded-lg font-mono text-xs leading-6">
                final_fee = max(<br />
                &nbsp;&nbsp;tier_fee (admin KM tier) <b>OR</b> owner_per_km × distance,<br />
                &nbsp;&nbsp;platform_min_fee (Surcharges tab)<br />
                ) × surcharge_multiplier (night/rain/festival/demand)
              </div>
              <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                <li><b>KM Tiers</b> tab — admin-defined km-range অনুযায়ী restaurant charge ও rider payout।</li>
                <li><b>Surcharges & Min Fee</b> tab — platform-wide minimum delivery fee এবং weather/peak/festival surcharge।</li>
                <li><b>Dynamic Pricing</b> tab — entry portal-এর first-km + per-km after রেট এবং service multiplier (food/parcel/bazar ইত্যাদি)।</li>
                <li><b>Owner per-km</b> থাকলে সেটা admin tier-এর জায়গায় apply হয়, কিন্তু platform min_fee সব সময় floor হিসেবে কাজ করে।</li>
              </ul>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
