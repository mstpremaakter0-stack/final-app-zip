# 🤖 Gemini Free Tier — Migration Guide (VS Code এর জন্য)

> ⚠️ **এই file শুধু VS Code এ migrate করার পর use করবেন।**
> Lovable এ এখন কিছুই change করার দরকার নেই — app আগের মতোই চলছে।

---

## কেন এটা দরকার

Lovable এ আপনার ৩টা AI edge function **Lovable AI Gateway** ব্যবহার করে:
- `ai-personalized-offer`
- `ai-stock-insights`
- (`ai-churn-predict` এবং `analyze-review-sentiment` — এই ২টা pure rule-based, কোনো AI key লাগে না ✅)

VS Code এ গেলে Lovable Gateway access থাকবে না। Solution: **Google Gemini free tier** (1,500 requests/day FREE)।

---

## Step 1: Free Gemini API Key নিন

1. যান: https://aistudio.google.com/apikey
2. Google account দিয়ে sign in করুন
3. **"Create API key"** button চাপুন
4. Key copy করুন (looks like `AIzaSy...`)

**Free tier limits:**
- ১,৫০০ requests/day
- ১৫ requests/minute
- কোনো credit card লাগে না

---

## Step 2: Supabase এ Secret Set করুন

VS Code terminal এ:

```bash
supabase secrets set GEMINI_API_KEY="AIzaSy..."
```

(পুরোনো `LOVABLE_API_KEY` এর দরকার নেই — delete করতে পারেন)

---

## Step 3: Edge Functions এ Code Change

নিচের ২টা file আপনার VS Code এ open করে edit করুন।

### 📝 File 1: `supabase/functions/ai-personalized-offer/index.ts`

খুঁজুন এই block:
```typescript
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
// ...
const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${LOVABLE_API_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "google/gemini-2.5-flash",
    messages: [...],
  }),
});
const aiData = await aiResp.json();
const message = aiData.choices?.[0]?.message?.content;
```

**Replace দিন এটা দিয়ে:**
```typescript
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
// ...
const aiResp = await fetch(
  `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_API_KEY}`,
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{
        parts: [{ text: systemPrompt + "\n\n" + userPrompt }]
      }]
    }),
  }
);
const aiData = await aiResp.json();
const message = aiData.candidates?.[0]?.content?.parts?.[0]?.text;
```

### 📝 File 2: `supabase/functions/ai-stock-insights/index.ts`

একই pattern follow করুন — উপরের template টা copy-paste করে আপনার specific prompts বসান।

---

## Step 4: Deploy

```bash
supabase functions deploy ai-personalized-offer
supabase functions deploy ai-stock-insights
```

---

## Step 5: Test

Owner dashboard এ যান → **Insights** page → AI suggestion generate করুন। Gemini থেকে response আসা উচিত।

---

## 🆘 Troubleshooting

**"API key not valid":**
- Key ঠিকমত copy হয়েছে কিনা check করুন
- `supabase secrets list` দিয়ে verify করুন

**"Quota exceeded" (429):**
- Day এ ১৫০০ request crossed। আগামী ২৪ ঘণ্টা wait করুন বা paid tier নিন।

**Empty response:**
- Gemini sometimes safety filter trigger করে। Prompt একটু softer করুন।

---

## 💰 Cost Comparison

| Provider | Free Tier | Paid |
|----------|-----------|------|
| **Gemini 1.5 Flash** ⭐ | ১,৫০০ req/day FREE | $0.075/1M tokens |
| OpenAI GPT-4o-mini | কোনো free না | $0.15/1M tokens |
| Lovable Gateway | Lovable credits এ চলে | Lovable pricing |

আপনার restaurant app এর scale এ Gemini free tier-ই যথেষ্ট।

---

## ✅ Summary

- **এখন Lovable এ:** কিছু করবেন না, app চলছে ✅
- **VS Code এ migrate এর পর:** এই guide follow করে ২টা file edit + deploy
- **Total time:** ১৫ মিনিট
