# 🔄 Lovable preview vs VS Code/Vercel — কেন feature/data কম দেখায়?

আপনি Lovable-এ একটা **আলাদা** Supabase backend ব্যবহার করেন, আর VS Code → GitHub → Vercel-এ সেটআপ করার সময় সাধারণত **নতুন** Supabase project বানাচ্ছেন। এই দুইটা backend আলাদা database — কোডে `.env` change করলে data auto migrate হয় না।

---

## 🧱 ১। Feature Matrix কম দেখাচ্ছে কেন?

`tier_feature_matrix` table-এ ৩৬টা feature row Lovable backend-এ আছে। এর মধ্যে শুধু ১৬টা migration file-এ hard-coded ছিল, বাকি ২০টা আমি Lovable UI দিয়ে যোগ করেছিলাম।

**Fix (এই commit-এ যোগ করা হয়েছে):**

`supabase/migrations/` folder-এ একটা নতুন seed migration আছে যেটা সব ৩৬টা feature row insert/update করে। নতুন Supabase project-এ:

```bash
supabase db push
```

চালালে সব feature চলে আসবে। আগের toggle setting থাকলে সেগুলো overwrite হবে না — শুধু label/description/sort order sync হয়।

---

## 🖼️ ২। Owner branding-এ logo/banner upload করার পরও customer menu-তে দেখা যায় না কেন?

৩টা সম্ভাব্য কারণ:

### a) Storage bucket / policy missing
নতুন Supabase backend-এ `restaurant-assets` bucket তৈরি না হলে upload fail হবে।

```sql
-- Verify bucket exists
select id, public from storage.buckets where id = 'restaurant-assets';
```

Migration গুলো ঠিকমতো push হলে এটা auto তৈরি হয়। না থাকলে dashboard → Storage → Create bucket (`restaurant-assets`, public)।

### b) Image upload হলেও DB-তে save হয়নি
আগে owner কে "Save" button চাপতে হতো। এখন upload হলেই DB-তে instant save হয় (এই commit-এ fix করা)।

### c) Public URL block হচ্ছে
Supabase project URL আর `.env`-এর `VITE_SUPABASE_URL` এক না হলে image URL ভুল project থেকে load হবে। দুইটা একই project-এর হওয়া বাধ্যতামূলক:

```env
VITE_SUPABASE_PROJECT_ID=xxxxx
VITE_SUPABASE_URL=https://xxxxx.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=eyJ...
```

---

## ✅ Vercel deployment checklist

1. Vercel → Project Settings → Environment Variables-এ এই ৩টা set করুন (Production + Preview দু'জায়গায়):
   - `VITE_SUPABASE_PROJECT_ID`
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
2. Env change-এর পর Vercel → Deployments → "Redeploy" চাপুন (rebuild ছাড়া Vite env effect হয় না)।
3. Supabase dashboard → Database → Migrations সব ১৩৫+ migration applied কিনা verify করুন।
4. Edge functions deploy: `supabase functions deploy --project-ref <YOUR_REF>`
5. Storage বাকেট: dashboard → Storage → `restaurant-assets`, `spin-screenshots` exist করছে কিনা check করুন।
6. Realtime: dashboard → Database → Replication → `supabase_realtime` publication-এ `orders`, `waiter_calls`, `restaurants`, `tier_feature_matrix`, `restaurant_feature_overrides` etc. add থাকতে হবে।

---

## ⚠️ Lovable backend → অন্য Supabase backend data move

Lovable backend-এর live data (restaurants, menu, orders, uploaded images) automatically যাবে না। দরকার হলে:

1. Lovable Cloud dashboard থেকে CSV export করুন প্রতিটা table-এর জন্য।
2. নতুন Supabase project-এ same table-এ CSV import করুন।
3. Storage bucket-এর files আলাদা ভাবে download/upload করতে হবে।

বড় পরিমাণ data হলে `pg_dump`/`pg_restore` ব্যবহার করুন।
