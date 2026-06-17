## লক্ষ্য

Super Admin একটা নতুন পেজে দেখতে পারবে কোন কোন order ৫ মিনিটের পরেও restaurant accept/confirm করেনি। সেখান থেকে সরাসরি call দিয়ে owner-কে জানাতে পারবে। App slow হবে না, simple interface, lightweight।

## কী বানাব

নতুন route: `/admin/late-orders` (sidebar-এ "Late Orders" link, badge সহ count দেখাবে)।

### Detection rule

- `online_orders.status = 'pending'` AND `created_at < now() - 5 min` = "late / not received"
- যখনই restaurant status `confirmed`/`preparing`/etc-এ নিয়ে যাবে → automatic list থেকে চলে যাবে (query filter দিয়ে, কোনো manual cleanup লাগবে না)

### List card-এ থাকবে

- Order code + কত মিনিট আগে এসেছে (যেমন "৭ মিনিট আগে")
- Restaurant name + phone (`restaurants.name`, `restaurants.phone`)
- Customer name + total
- ৩টা button:
  1. **📞 Call** — `tel:` link, phone dial করবে
  2. **✅ Call Completed** — card-টা hide হয়ে যাবে (localStorage-এ snooze, order id + timestamp; auto-clear ১ ঘণ্টা পর)
  3. **⏰ ২ মিনিট পর আবার** — card-টা ২ মিনিটের জন্য hide, timer শেষে আবার দেখাবে (যদি তখনও pending থাকে)
  4. call completed  auto page refresh hobe 
  5. 2 minute por je gula dekha jabe oi gula te mark thakbe je agew call deoya hoichy amon 

### Performance & UX

- প্রথমে শুধু **৩০টা** latest pending-late order load হবে (`limit 30`)
- নিচে "See More" button — click করলে আরো ৩০টা load হবে (pagination, offset/range)
- Auto-refresh প্রতি ৩০ সেকেন্ডে (react-query `refetchInterval`)
- Realtime subscription **নয়** (slow হওয়া এড়াতে) — শুধু polling
- Snooze state localStorage-এ (no DB write, app slow হবে না)
- Empty state: "সব order time-এ receive হয়েছে ✅"

### Technical bits

- New hook: `src/hooks/useLateOrders.tsx` — single supabase query joining `online_orders` + `restaurants(name, phone)`, filter: `status=pending`, `created_at < now-5min`, order by created_at asc, limit/range
- New page: `src/pages/admin/AdminLateOrders.tsx`
- Route register: `src/App.tsx`
- Sidebar link: AdminLayout (badge with count from same hook)
- localStorage helper inline in page for snooze (Map of orderId → expiresAt)

### কী বানাবো না

- কোনো নতুন DB table / migration নেই (existing data দিয়েই কাজ হবে)
- কোনো push notification / cron job এখন নেই (শুধু in-app list)
- Edge function নেই — সব client-side query

## পরিবর্তিত / নতুন file

- নতুন: `src/hooks/useLateOrders.tsx`
- নতুন: `src/pages/admin/AdminLateOrders.tsx`
- edit: `src/App.tsx` (route)
- edit: `src/pages/admin/AdminLayout.tsx` (sidebar link + badge)