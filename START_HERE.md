# 🚀 START HERE — VS Code এ Setup (Bangla Quick Guide)

আপনার নিজের Supabase account এ পুরো app migrate করার সবচেয়ে সরল guide।
**মোট সময়: ১০-১৫ মিনিট।**

---

## 📋 যা যা লাগবে

1. ✅ **Supabase account** ও একটা **খালি project** — https://supabase.com/dashboard
2. ✅ **Node.js / Bun** install — https://bun.sh (recommended) বা https://nodejs.org
3. ✅ **Supabase CLI** install (নিচে dekhachi)
4. ✅ আপনার Supabase project এর:
   - **Project ref** (URL এ থাকে: `supabase.com/dashboard/project/XXXXX`)
   - **Anon key** (Dashboard → Project Settings → API → `anon public`)
   - **Database password** (Dashboard → Project Settings → Database)

---

## 🛠️ Step 1 — Supabase CLI Install

| OS | Command |
|---|---|
| **Mac** | `brew install supabase/tap/supabase` |
| **Windows** | `scoop install supabase` (scoop install লাগবে আগে) |
| **Linux / WSL** | `npm install -g supabase` |

Verify: `supabase --version`

---

## 🛠️ Step 2 — Code Clone (যদি না করে থাকেন)

Lovable top-right এ **GitHub** → Connect → Push to GitHub repo।

তারপর VS Code terminal এ:
```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPO.git
cd YOUR_REPO
```

---

## 🛠️ Step 3 — Supabase Login

```bash
supabase login
```

Browser খুলে যাবে → Supabase account দিয়ে login করুন → terminal এ ফিরে আসবে।

---

## 🛠️ Step 4 — Magic Script চালান (সব এক command এ)

```bash
chmod +x scripts/setup-new-supabase.sh
./scripts/setup-new-supabase.sh
```

Script যা জিজ্ঞেস করবে:
1. **Project ref** — paste করুন
2. **Anon key** — paste করুন
3. **Database password** — paste করুন (linking এর সময়)
4. **Demo seed data?** — `y` চাপলে sample restaurant/menu load হবে

Script যা করবে (auto):
- ✅ `.env` file তৈরি করবে আপনার keys দিয়ে
- ✅ `supabase/config.toml` update করবে
- ✅ ১৩৪টা database migration push করবে
- ✅ ১৭টা edge function deploy করবে
- ✅ Optional: demo data seed করবে

**সময়**: ৩-৫ মিনিট।

---

## 🛠️ Step 5 — App চালান

```bash
bun install
bun dev
```

বা:
```bash
npm install
npm run dev
```

Browser এ: **http://localhost:5173**

---

## 🛠️ Step 6 — First Admin Account

1. http://localhost:5173/auth → Sign up করুন
2. http://localhost:5173/admin-portal-x7k9/setup → **Claim super admin** চাপুন
3. এখন `/admin-portal-x7k9/overview` এ admin panel পাবেন
4. Admin থেকে নিজের প্রথম restaurant approve করুন → owner dashboard এ যান → menu add করুন → order test করুন

---

## 🐛 Order Button কাজ না করলে?

**৯০% cases এ এই ৩টার একটা:**

### 1. `.env` file তৈরি হয়নি
Browser console (F12) এ দেখুন error: `supabaseUrl is required` — তাহলে `.env` missing।
**Fix**: Step 4 এর script আবার চালান, বা manually:
```bash
cp .env.example .env
# তারপর .env এ আপনার project এর values বসান
```

### 2. Dev server restart হয়নি
`.env` change এর পর **Ctrl+C** দিয়ে `bun dev` বন্ধ করে আবার চালান। Vite env files শুধু startup এ load করে।

### 3. Restaurant `is_approved=false`
Admin panel এ গিয়ে নিজের restaurant **approve** করেন। নয়তো order RPC fail হবে।

Check করুন (Supabase SQL Editor এ):
```sql
SELECT name, is_approved, is_suspended FROM restaurants;
```

---

## 🔑 Optional Secrets (পরে set করবেন, যখন লাগবে)

```bash
# Email sending (resend.com থেকে FREE key)
supabase secrets set RESEND_API_KEY="re_xxx"

# Super admin code (যা ইচ্ছা strong string)
supabase secrets set SUPER_ADMIN_ACCESS_CODE="my-super-secret-2026"

# AI features (Google Gemini FREE — https://aistudio.google.com/apikey)
supabase secrets set LOVABLE_API_KEY="AIzaSy..."
```

`LOVABLE_API_KEY` set না করলে এই ৪টা feature কাজ করবে না (বাকি app চলবে):
- AI churn prediction
- AI personalized offer
- AI stock insights
- AI review sentiment (এটা rule-based fallback আছে)

---

## 📚 আরও Detailed Help

- **MIGRATION_TO_VSCODE.md** — Step-by-step manual guide (script ছাড়া)
- **GEMINI_MIGRATION_GUIDE.md** — AI features Lovable থেকে Gemini এ switch করার guide

---

## 🎯 Important Notes

- **Lovable Cloud-এর live data এই migration এ আসবে না** — শুধু schema (tables structure) যাবে। Live data move করতে হলে আলাদা `pg_dump` লাগবে এবং Lovable support এর সাহায্য লাগতে পারে।
- **আপনি seed data দিয়ে শুরু করতে পারেন** — `y` চাপলে script demo restaurant + menu + customers load করবে।
- **Storage buckets** migrations এর মধ্যেই auto create হবে।
- **Realtime** enable করতে dashboard → Database → Replication এ গিয়ে `supabase_realtime` publication এ tables add করুন (orders, waiter_calls, ইত্যাদি)।

---

কোনো step এ আটকালে exact error message সহ জিজ্ঞেস করবেন।
