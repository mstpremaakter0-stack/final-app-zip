# Backend Migration Guide (Bangla)

Super Admin panel-এর `/admin-portal-x7k9/backend-migration` page থেকে এই app-এর পুরো backend (schema + storage policies) অন্য একটা Supabase project-এ push করতে পারবেন।

## কখন দরকার

- নতুন Supabase project-এ পুরো app migrate করতে চান
- Vercel-এ self-host করার জন্য আলাদা backend লাগবে
- Production থেকে staging copy বানাতে চান

## Prerequisites (একবার)

1. **নতুন/empty Supabase project তৈরি করুন** — supabase.com → New Project
2. সেই project-এর **region মনে রাখুন** (e.g. Singapore = ap-southeast-1)
3. Edge function-টা একবার deploy করুন (terminal দরকার):
   ```bash
   npm run bundle:migrations
   npx supabase link --project-ref dnkwjbnfnegmltxldwjx
   npx supabase functions deploy backend-migrator
   ```

## Migration Steps

### Step 1: Credentials সংগ্রহ
নতুন Supabase project-এর Dashboard থেকে নিন:
- **Project URL**: Settings → API → Project URL
- **Service Role Key**: Settings → API → `service_role` secret
- **Database Password**: Settings → Database → Connection password
- **Region**: Settings → Database → "Connection pooling" section-এ region দেখাবে

### Step 2: Test Connection
Page-এ সব input দিয়ে **🔌 Test Connection** চাপুন। দেখাবে:
- Source ref vs Target ref (separate হতে হবে)
- Existing tables (empty থাকলে best)
- DB size, region match

⚠️ যদি `restaurants`/`orders`/`menu_items` table দেখায় → সেটা active project, push করবেন না!

### Step 3: Dry Run (recommended)
**🧪 Dry Run** চেপে প্রথম 3টা migration test করুন। Apply হয়ে rollback হবে — কোনো data persist হবে না। কাজ করলে next step।

### Step 4: Triple Confirmation + Start
3টা checkbox tick করে **🚀 Start Full Migration** চাপুন। Progress bar + live log দেখাবে।

### Step 5: যদি কোনো migration fail হয়
- Error + SQL preview দেখাবে
- **Skip & Continue** button চেপে সেই migration skip করে next-গুলো চালাতে পারবেন
- পরে manual fix করতে পারবেন

### Step 6: Edge Functions + Frontend Switch
Migration শেষ হলে:
```bash
npx supabase link --project-ref <NEW-REF>
npx supabase functions deploy
```
Vercel environment variables update:
- `VITE_SUPABASE_URL` = নতুন project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` = নতুন anon key
- `VITE_SUPABASE_PROJECT_ID` = নতুন ref

Vercel-এ redeploy → নতুন project-এ super admin signup → done!

## কী Migrate হবে / হবে না

✅ **হবে**:
- সব 142 SQL migrations (tables, policies, triggers, functions)
- Storage buckets (`restaurant-assets`, `spin-screenshots`, `menu-images`)
- Extensions (`pgcrypto`, `uuid-ossp`)

❌ **হবে না** (manually করতে হবে):
- Auth users (security reasons — নতুন project-এ আবার signup করুন)
- Storage bucket-এর actual ফাইল (image, etc.)
- Existing data rows (পুরনো restaurants, orders ইত্যাদি)
- Edge functions code (CLI দিয়ে deploy করতে হবে)
- Edge function secrets (Supabase Dashboard → Edge Functions → Secrets)

## Safety Features

- 🛡 Source ও Target ref same হলে hard block
- ⚠️ Production-like tables থাকলে warning + block
- 🔄 Tracker table (`_lovable_migrations`) — re-run safe
- 💾 প্রতি migration আলাদা transaction-এ — partial fail হলে rollback
- 🔐 Credentials শুধু request memory-তে — DB/log-এ save হয় না

## Troubleshooting

| Error | কারণ | সমাধান |
|-------|------|--------|
| Connection failed | ভুল region | Region dropdown থেকে Supabase project-এর actual region select করুন |
| `password authentication failed` | ভুল DB password | Settings → Database → Reset password |
| `relation already exists` | partial run | Skip & Continue চাপুন |
| 403 Forbidden | super_admin role নেই | Admin user দিয়ে login করুন |
| Edge function timeout | normal | UI batch করে — পরের batch-এ continue করবে |

## Bundle Update

Lovable-এ নতুন migration add হলে edge function rebuild করতে হবে:
```bash
npm run bundle:migrations
npx supabase functions deploy backend-migrator
```
