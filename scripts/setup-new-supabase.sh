#!/usr/bin/env bash
# ============================================================
# Flavor! — One-Command Supabase Migration Script
# ============================================================
# এই script আপনার নিজের Supabase project এ পুরো backend
# (tables, RLS, edge functions, optional seed data) deploy করে।
#
# Usage: ./scripts/setup-new-supabase.sh
# ============================================================

set -e

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}"
echo "╔══════════════════════════════════════════════════╗"
echo "║   🚀 Flavor! — Supabase Migration Wizard         ║"
echo "╚══════════════════════════════════════════════════╝"
echo -e "${NC}"

# ---- Step 0: Sanity checks ----
echo -e "${BLUE}🔍 Step 0/6: Tools check...${NC}"

if ! command -v supabase &> /dev/null; then
  echo -e "${RED}❌ Supabase CLI পাওয়া যায়নি।${NC}"
  echo "   Install:"
  echo "     Mac:     brew install supabase/tap/supabase"
  echo "     Windows: scoop install supabase"
  echo "     Linux:   npm install -g supabase"
  exit 1
fi
echo -e "${GREEN}✅ Supabase CLI found${NC} ($(supabase --version))"

if ! command -v bun &> /dev/null && ! command -v npm &> /dev/null; then
  echo -e "${RED}❌ bun বা npm কোনোটাই পাওয়া যায়নি।${NC}"
  exit 1
fi

# ---- Step 1: Project ref input ----
echo ""
echo -e "${BLUE}📝 Step 1/6: আপনার Supabase project ref বলুন${NC}"
echo "   (Dashboard URL এ পাবেন: supabase.com/dashboard/project/XXXXXXXX)"
echo ""
read -p "   Project ref: " PROJECT_REF

if [ -z "$PROJECT_REF" ]; then
  echo -e "${RED}❌ Project ref খালি দেওয়া যাবে না।${NC}"
  exit 1
fi

if [[ ! "$PROJECT_REF" =~ ^[a-z]{20}$ ]]; then
  echo -e "${YELLOW}⚠️  Project ref সাধারণত ২০টা lowercase letter হয়। আপনি দিয়েছেন: $PROJECT_REF${NC}"
  read -p "   continue? (y/n): " CONFIRM
  [ "$CONFIRM" != "y" ] && exit 1
fi

# ---- Step 2: Anon key input ----
echo ""
echo -e "${BLUE}🔑 Step 2/6: আপনার anon (publishable) key দিন${NC}"
echo "   (Dashboard → Project Settings → API → anon public)"
echo ""
read -p "   Anon key (eyJhbG...): " ANON_KEY

if [ -z "$ANON_KEY" ] || [[ ! "$ANON_KEY" =~ ^eyJ ]]; then
  echo -e "${RED}❌ Anon key invalid (eyJ দিয়ে শুরু হওয়া উচিত)।${NC}"
  exit 1
fi

# ---- Step 3: Update config files ----
echo ""
echo -e "${BLUE}⚙️  Step 3/6: config files update করছি...${NC}"

# Update supabase/config.toml
if [ -f "supabase/config.toml" ]; then
  # macOS/Linux compatible sed
  if [[ "$OSTYPE" == "darwin"* ]]; then
    sed -i '' "s/^project_id = .*/project_id = \"$PROJECT_REF\"/" supabase/config.toml
  else
    sed -i "s/^project_id = .*/project_id = \"$PROJECT_REF\"/" supabase/config.toml
  fi
  echo -e "${GREEN}   ✅ supabase/config.toml updated${NC}"
fi

# Create/update .env
cat > .env <<EOF
VITE_SUPABASE_PROJECT_ID="$PROJECT_REF"
VITE_SUPABASE_URL="https://$PROJECT_REF.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="$ANON_KEY"
EOF
echo -e "${GREEN}   ✅ .env file created${NC}"

# ---- Step 4: Link project ----
echo ""
echo -e "${BLUE}🔗 Step 4/6: Supabase project link করছি...${NC}"
echo -e "${YELLOW}   (database password চাইবে — Dashboard → Project Settings → Database থেকে নিন)${NC}"
echo ""

supabase link --project-ref "$PROJECT_REF" || {
  echo -e "${RED}❌ Link fail।${NC}"
  echo "   কারণ হতে পারে:"
  echo "   1. 'supabase login' করেননি — এটা চালান প্রথমে"
  echo "   2. ভুল database password দিয়েছেন"
  echo "   3. Project ref ভুল"
  exit 1
}
echo -e "${GREEN}✅ Project linked${NC}"

# ---- Step 5: Push migrations ----
echo ""
MIGRATION_COUNT=$(ls supabase/migrations/*.sql 2>/dev/null | wc -l | tr -d ' ')
echo -e "${BLUE}📦 Step 5/6: Database migrations push করছি (${MIGRATION_COUNT}টা)...${NC}"
echo -e "${YELLOW}   (২-৫ মিনিট লাগতে পারে)${NC}"
echo ""

supabase db push || {
  echo -e "${RED}❌ Migration fail। উপরের error দেখুন।${NC}"
  echo "   সাধারণত cause: previous partial migration। Solutions:"
  echo "   1. Dashboard → Database → Reset (CAREFUL: data delete হবে)"
  echo "   2. বা নতুন একটা Supabase project বানিয়ে আবার চালান"
  exit 1
}
echo -e "${GREEN}✅ All migrations pushed${NC}"

# ---- Step 6: Deploy edge functions ----
echo ""
FN_COUNT=$(ls -d supabase/functions/*/ 2>/dev/null | grep -v _shared | wc -l | tr -d ' ')
echo -e "${BLUE}⚡ Step 6/6: Edge functions deploy করছি (${FN_COUNT}টা)...${NC}"

DEPLOY_FAILED=()
for fn_dir in supabase/functions/*/; do
  fn_name=$(basename "$fn_dir")
  if [ "$fn_name" != "_shared" ]; then
    echo -n "   → $fn_name ... "
    if supabase functions deploy "$fn_name" --no-verify-jwt > /tmp/fn-deploy.log 2>&1; then
      echo -e "${GREEN}✓${NC}"
    else
      echo -e "${RED}✗${NC}"
      DEPLOY_FAILED+=("$fn_name")
    fi
  fi
done

if [ ${#DEPLOY_FAILED[@]} -gt 0 ]; then
  echo -e "${YELLOW}⚠️  ${#DEPLOY_FAILED[@]}টা function deploy fail করেছে: ${DEPLOY_FAILED[*]}${NC}"
  echo "   এগুলো ছাড়া app চলবে কিন্তু সংশ্লিষ্ট features কাজ করবে না।"
fi

# ---- Optional: Seed data ----
echo ""
echo -e "${BLUE}🌱 Optional: Demo seed data load করব?${NC}"
echo "   (sample restaurant, menu, customers — testing এর জন্য)"
read -p "   (y/n): " SEED

if [ "$SEED" = "y" ] || [ "$SEED" = "Y" ]; then
  if [ -f "supabase/seed.sql" ]; then
    echo "   → Seeding..."
    PGPASSWORD_PROMPT=$(supabase status 2>/dev/null | grep "DB Password" | awk '{print $NF}')
    psql "$(supabase status 2>/dev/null | grep "DB URL" | awk '{print $NF}')" -f supabase/seed.sql 2>/dev/null && \
      echo -e "${GREEN}   ✅ Demo data loaded${NC}" || \
      echo -e "${YELLOW}   ⚠️  Auto seed fail। Manually চালান: supabase db execute --file supabase/seed.sql${NC}"
  fi
fi

# ---- Verify ----
echo ""
echo -e "${BLUE}🔬 Verifying setup...${NC}"
TABLE_CHECK=$(supabase db execute "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'" 2>/dev/null | grep -E '^\s*[0-9]+' | head -1 | tr -d ' ')
if [ -n "$TABLE_CHECK" ] && [ "$TABLE_CHECK" -gt "10" ]; then
  echo -e "${GREEN}   ✅ ${TABLE_CHECK}টা public table পাওয়া গেছে${NC}"
else
  echo -e "${YELLOW}   ⚠️  Table count verify করা যায়নি — manually check করুন dashboard এ${NC}"
fi

# ---- Done ----
echo ""
echo -e "${GREEN}"
echo "╔══════════════════════════════════════════════════╗"
echo "║   ✅ Setup Complete!                             ║"
echo "╚══════════════════════════════════════════════════╝"
echo -e "${NC}"
echo ""
echo "📌 পরবর্তী Steps (manually করুন):"
echo ""
echo "1. Edge function secrets set করুন (যদি ব্যবহার করেন):"
echo "   supabase secrets set RESEND_API_KEY=\"re_xxx\"           # email এর জন্য"
echo "   supabase secrets set SUPER_ADMIN_ACCESS_CODE=\"xxx\"     # admin code"
echo "   supabase secrets set LOVABLE_API_KEY=\"xxx\"             # AI features"
echo ""
echo "2. App চালান:"
echo -e "   ${GREEN}bun install && bun dev${NC}"
echo "   বা: npm install && npm run dev"
echo ""
echo "3. Browser এ open করুন: http://localhost:5173"
echo ""
echo "4. First-time admin setup:"
echo "   → /auth এ গিয়ে account তৈরি করুন"
echo "   → /admin-portal-x7k9/setup এ গিয়ে \"Claim super admin\" চাপুন"
echo ""
echo "🐛 কোনো issue হলে: START_HERE.md দেখুন"
echo ""
