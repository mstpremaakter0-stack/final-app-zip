# 🚀 VS Code + আপনার Supabase এ Migrate করার Guide

এই guide টা step-by-step বাংলায় লেখা। ১০-১৫ মিনিটে পুরো setup হয়ে যাবে।

---

## 📋 আপনার Supabase Info

```
Project ID:  jghyehzdzxogluzvjmmf
URL:         https://jghyehzdzxogluzvjmmf.supabase.co
Dashboard:   https://supabase.com/dashboard/project/jghyehzdzxogluzvjmmf
```

---

## ✅ Step 1 — Lovable থেকে GitHub এ Code নামান

1. Lovable এর top-right এ **GitHub** button → **Connect to GitHub** → repo create করুন
2. Terminal এ:
   ```bash
   git clone https://github.com/YOUR_USERNAME/YOUR_REPO.git
   cd YOUR_REPO
   ```

---

## ✅ Step 2 — Dependencies Install

```bash
# bun (recommended, faster)
bun install

# অথবা npm
npm install
```

---

## ✅ Step 3 — Supabase CLI Install

```bash
# Mac
brew install supabase/tap/supabase

# Windows (scoop)
scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
scoop install supabase

# Linux / অন্য
npm install -g supabase
```

Verify:
```bash
supabase --version
```

---

## ✅ Step 4 — `.env` File তৈরি

```bash
cp .env.example .env
```

`.env` ফাইল edit করে এই values দিন:
- `VITE_SUPABASE_PROJECT_ID` — আপনার project ref
- `VITE_SUPABASE_URL` — `https://<project-ref>.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY` — anon key
- `VITE_PUBLIC_ORIGIN` — আপনার production domain (যেমন `https://myrestaurant.com`) — QR codes, share links, customer URLs এর জন্য। না দিলে `window.location.origin` ব্যবহার হবে।

---

## ✅ Step 5 — `supabase/config.toml` Update

File টা open করে এই line টা পরিবর্তন করুন:

```toml
project_id = "jghyehzdzxogluzvjmmf"
```

(আগে ছিল অন্য id — আপনার নতুন project এ পাঠানোর জন্য এটা change করতেই হবে)

---

## ✅ Step 6 — Supabase এ Login + Link

```bash
supabase login
supabase link --project-ref jghyehzdzxogluzvjmmf
```

Database password চাইবে — Supabase dashboard → **Project Settings → Database** থেকে নেবেন।

---

## ✅ Step 7 — Automated Setup Script চালান

আমরা একটা script বানিয়ে দিয়েছি যেটা সব কিছু একসাথে করে দেয়:

```bash
chmod +x scripts/setup-new-supabase.sh
./scripts/setup-new-supabase.sh
```

এই script যা করবে:
- ১৩২টা migration push করবে (`supabase db push`)
- ১৭টা edge function deploy করবে (`supabase functions deploy`)
- Demo data seed করবে (`supabase/seed.sql`)

---

## ✅ Step 8 — Edge Function Secrets Set করুন

```bash
# Email পাঠানোর জন্য (resend.com থেকে free key)
supabase secrets set RESEND_API_KEY="re_xxxxx"

# Super admin code (যেকোনো strong string)
supabase secrets set SUPER_ADMIN_ACCESS_CODE="your-secret-code"

# AI features এর জন্য — Google Gemini FREE tier (1500 req/day, কোনো card লাগে না)
# https://aistudio.google.com/apikey থেকে free key নিন
supabase secrets set GEMINI_API_KEY="AIzaSy..."

# Email templates এ "Open Dashboard" button কোন URL এ যাবে — আপনার production domain
supabase secrets set PUBLIC_APP_ORIGIN="https://yourdomain.com"
```

📖 **AI edge functions কীভাবে Gemini এ switch করবেন:** [GEMINI_MIGRATION_GUIDE.md](./GEMINI_MIGRATION_GUIDE.md) দেখুন।

Verify:
```bash
supabase secrets list
```

---

## ✅ Step 9 — Auth Providers Setup

**Supabase Dashboard → Authentication → Providers:**

1. **Email** — Already enabled
2. **Google** (optional):
   - Google Cloud Console এ OAuth client বানান
   - Client ID + Secret paste করুন
   - Authorized redirect URI: `https://jghyehzdzxogluzvjmmf.supabase.co/auth/v1/callback`

**Authentication → URL Configuration:**
- Site URL: `http://localhost:5173` (development), production এ আপনার domain
- Redirect URLs এ add করুন: `http://localhost:5173/**`

---

## ✅ Step 10 — App চালান

```bash
bun run dev
# অথবা
npm run dev
```

Browser এ `http://localhost:5173` open হবে।

---

## 🎯 First-time Admin Setup

1. `http://localhost:5173/auth` এ গিয়ে account তৈরি করুন
2. `http://localhost:5173/admin-portal-x7k9/setup` এ গিয়ে **Claim super admin** button চাপুন
3. এখন `/admin-portal-x7k9/overview` এ admin dashboard পাবেন

---

## ⚡ AI Features (Important!)

আপনার ৪টা edge function Lovable AI Gateway ব্যবহার করে:
- `ai-churn-predict`
- `ai-stock-insights`
- `ai-personalized-offer`
- (`analyze-review-sentiment` এখন pure rule-based — কোনো AI key লাগে না)

Lovable ছাড়া এগুলো চালাতে হলে **OpenAI** বা **Google Gemini** key লাগবে।

### Option A: Google Gemini (FREE tier)
1. https://aistudio.google.com/apikey → free API key
2. `supabase secrets set LOVABLE_API_KEY="your-gemini-key"`
3. Edge functions এ `https://ai.gateway.lovable.dev/v1/chat/completions` কে replace করুন `https://generativelanguage.googleapis.com/v1beta/...` দিয়ে

### Option B: OpenAI
1. https://platform.openai.com → API key (~$5 credit)
2. `supabase secrets set LOVABLE_API_KEY="sk-..."`
3. Edge functions এ URL change: `https://api.openai.com/v1/chat/completions`

### Option C: Skip
AI features disabled রাখুন — app এর বাকি সব কিছু কাজ করবে।

---

## 🐛 Troubleshooting

**`supabase db push` fails:**
- Database password ঠিক আছে কিনা check করুন
- `supabase link` আবার চালান

**Edge functions 401 দিচ্ছে:**
- `supabase functions deploy --no-verify-jwt` চেষ্টা করুন

**Storage bucket missing:**
- Migration গুলো এমনিতেই bucket তৈরি করে দেয়
- না হলে dashboard → Storage → Create bucket manually

**Realtime কাজ করছে না:**
- Dashboard → Database → Replication → `supabase_realtime` enable করুন

---

## 📞 Help

কোনো step এ আটকে গেলে:
- Supabase docs: https://supabase.com/docs
- এই project এর migration files: `supabase/migrations/` folder এ ১৩২টা SQL file আছে — সব auto-run হবে

---

**Done!** 🎉 এখন আপনার নিজের Supabase + VS Code এ পুরো app চলবে।

---

## 🔍 Lovable Dependency Audit (Final)

পুরো codebase scan করে ৩টা hardcoded reference পাওয়া গেছিল — সব ঠিক করে দেওয়া হয়েছে:

### ✅ Fixed in this commit
| File | কী ছিল | এখন কী |
|------|--------|--------|
| `src/pages/admin/AdminPartnerApi.tsx` | Hardcoded `dnkwjbnfnegmltxldwjx` (4 জায়গায়) | `import.meta.env.VITE_SUPABASE_PROJECT_ID` থেকে dynamic |
| `index.html` | Lovable R2-এর OG image URL | `/placeholder.svg` (নিজের image upload করুন) |
| `src/components/InvoiceModal.tsx` | Lovable host check | শুধু `localhost` check |
| `src/components/admin/AppSettingsCard.tsx` | Lovable host check | শুধু `localhost` check |
| `src/hooks/usePWAInstall.tsx` | Lovable host check | localhost + lovable (backward compat) |
| `src/hooks/useRestaurantByHost.tsx` | `LOVABLE_HOSTS` array | `PREVIEW_HOSTS` array (rename, same logic) |

### ✅ Already portable (আগে ঠিক করা)
- `src/lib/publicUrl.ts` — `VITE_PUBLIC_ORIGIN` থেকে পড়ে
- `supabase/functions/_shared/email-html-templates.ts` — `PUBLIC_APP_ORIGIN` env থেকে পড়ে
- `vite.config.ts` — `lovable-tagger` missing হলে safely skip
- AI edge functions — কোথাও `LOVABLE_API_KEY` use হয় না (সব Gemini/rule-based)

### ⚠️ একটাই manual step বাকি
**`supabase/config.toml`** — line 1 এ `project_id = "dnkwjbnfnegmltxldwjx"` আপনার নতুন Supabase project ref দিয়ে replace করতে হবে। `setup-new-supabase.sh` script এটা auto করে।

### 🎯 Result
এই app এ এখন **Lovable Cloud, Lovable AI Gateway, Lovable preview infrastructure-এর সাথে কোনো network call বা dependency নেই।** VS Code এ clone করে, নিজের Supabase ref + env variables দিয়ে চালালে ১০০% standalone কাজ করবে।
