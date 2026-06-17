# Flavor! — Restaurant QR Ordering System

Mobile-first restaurant ordering app। Customer QR scan করে অর্ডার দেয়, owner dashboard থেকে সব manage করে।

## 🚀 Quick Start (Lovable)

App এই মুহূর্তে Lovable Cloud এ চলছে। Browser এ live preview দেখুন।

## 💻 VS Code এ Local Development + নিজের Supabase

পুরো app নিজের Supabase project এ migrate করতে চান? পড়ুন: **[MIGRATION_TO_VSCODE.md](./MIGRATION_TO_VSCODE.md)**

Quick version:
```bash
git clone <your-repo>
cd <repo>
bun install
cp .env.example .env
chmod +x scripts/setup-new-supabase.sh
./scripts/setup-new-supabase.sh
bun run dev
```

## 🏗️ Tech Stack

- **Frontend**: React 18 + Vite + TypeScript + Tailwind CSS
- **Backend**: Supabase (Postgres + Auth + Edge Functions + Realtime + Storage)
- **AI**: Lovable AI Gateway (Gemini / OpenAI)
- **PWA**: Service Worker + Web Push

## 📁 Key Folders

```
src/
  pages/          # Routes (customer, owner, admin, kitchen, staff)
  components/     # Reusable UI
  hooks/          # Data fetching + business logic
  i18n/           # Bangla + English translations
supabase/
  migrations/     # 132 SQL migrations
  functions/      # 17 edge functions
  seed.sql        # Demo data
```

## 🔑 Routes

- `/` — Landing page
- `/auth` — Owner sign in/up
- `/r/:slug` — Customer menu (QR landing)
- `/owner/dashboard` — Restaurant owner hub
- `/kitchen` — Kitchen display
- `/admin-portal-x7k9/setup` — First-time admin claim

## 📝 License

Private project.
