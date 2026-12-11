<div align="center">

# 🪙 worthit

**満足度から未来の買い物を最適化する家計簿**
*Optimize tomorrow's spending from yesterday's satisfaction.*

[![Live Demo](https://img.shields.io/badge/Live%20Demo-device--only-ff2e83?style=for-the-badge)](https://worthit-sigma.vercel.app)
[![CI](https://github.com/yukijames25/worthit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/yukijames25/worthit/actions/workflows/ci.yml)
[![Stack](https://img.shields.io/badge/Stack-React%2019%20%2B%20Vite%20%2B%20PWA-5b8def?style=for-the-badge)](#-tech-stack)
[![Built with AI](https://img.shields.io/badge/Built%20with-Claude%20pair%20programming-A66BFF?style=for-the-badge)](./docs/AI_BUILD_PROCESS.md)

</div>

> **Current status (Dec 2026): portfolio demo.** The live site runs **entirely on your device** — no sign-in, no server, no payments. Records stay in your browser's storage.
> The cloud version (Supabase sync, household sharing, Notion sync, AI coach, Stripe billing) was designed and built, and its code stays in this repository as a **design record**, but it is **not deployed**. See [What's in the demo](#-whats-inside) for exactly what runs where.

---

## 🎯 What it is

A budget app **rebuilt around purchase satisfaction**, not just totals.

Each expense gets a one-tap rating — **👍 I'm glad I bought this** or **👎 I wish I hadn't**. An advice engine then surfaces *"keep doing this"* and *"watch out for this"* categories specifically for you, and the personality diagnosis takes your fulfillment ratio into account.

A traditional household ledger asks **how much** you spent. worthit asks **whether it was worth it.**

## ✨ What's inside

### Works in the live demo (device-only)

| | |
|---|---|
| 🏦 **Bank-statement view** | Income and expenses on a single timeline, grouped by day. |
| 👍👎 **Inline satisfaction rating** | One-tap good / bad on every expense. No modal. |
| 🧭 **Satisfaction-driven advice** | Recommended spending vs warnings, ranked by net-good. |
| 🎭 **Personality diagnosis (5 types)** | Updated to weigh good/bad ratio. |
| 📅 **Monthly chart + budget tracker** | 6-month trend + projected overrun. |
| 🔄 **Recurring transactions** | Rent / subscriptions auto-log on app open. |
| 🏷️ **Custom categories** | Edit emoji, color, kind. |
| 📤 **CSV import / export** | Full round-trip with duplicate detection. |
| 📴 **Offline PWA** | Add to home screen; works without a connection. |
| 🌗 **Dark / Light / System** | + small/medium/large font scaling. |
| 🌐 **i18n (ja / en)** | Auto-detected from browser, switchable in Settings. |
| 🔁 **Live update banner** | Polls for new deployments, prompts user to reload. |
| 🧪 **Unit tests + CI** | Vitest on pure functions (scoring, advice, period, CSV, recurring math, subscription audit), run with lint, type check and build on every push. |

Pro features that run on the device (PDF reports via client-side jsPDF, per-category budgets, the full subscription declutter view) are shown as **"準備中" (coming soon)** in the demo. Nothing is sold.

### Designed and built, not deployed (code kept as a design record)

| | |
|---|---|
| ☁️ **Cloud sync (Supabase)** | Google OAuth + Row Level Security, one-time LocalStorage → cloud migration. |
| 💳 **Stripe Pro tier (¥480/月 planned)** | Checkout + Customer Portal + Webhook → Supabase sync (`api/`). |
| 📷 **Receipt images** | Compressed client-side, stored in Supabase Storage with RLS. |
| 👨‍👩‍👧 **Household sharing** | Invite family members via link; share transactions in real-time. |
| 📝 **Notion auto-sync** | Every new transaction also appears in your Notion database. |
| 🤖 **AI Personal FP** | Groq (Llama 3.3) primary + Gemini Flash fallback, via a serverless function. |

The demo hides the entry points for these features, and `api/` is excluded from deployment (`.vercelignore`). Known open items for the cloud version are in [`docs/SECURITY_RLS_AUDIT.md`](./docs/SECURITY_RLS_AUDIT.md) and [`docs/OPERATIONS.md`](./docs/OPERATIONS.md).

## 🚀 Try it

→ **[worthit-sigma.vercel.app](https://worthit-sigma.vercel.app)**

No account needed: everything is saved in your browser on this device. Click **"まずはサンプルデータで試してみる"** to seed a few weeks of fake data and see the advice engine in action.

> 📱 Add it to your phone's home screen for a native-feeling install (PWA).
>
> ⚠️ Clearing browser data deletes your records. Use **CSV export** in Settings to keep a copy.

## 🏗️ Architecture

**Live demo:** Vercel serves the static PWA; all logic and data stay in the browser (LocalStorage). No serverless functions are deployed.

**Cloud design (in the repo, not deployed):**

```
┌─────────────────────────────────────────────┐
│  React 19 + Vite + TypeScript (strict)     │
│  Tailwind CSS · Recharts · Lucide icons    │
└─────────────────────────────────────────────┘
                     │
       ┌─────────────┴──────────────┐
       │                            │
┌──────▼───────┐         ┌──────────▼──────────┐
│ LocalStorage │         │ Supabase Postgres   │
│ (offline)    │         │ + Row Level Security│
└──────────────┘         │ + Google OAuth      │
                         └─────────────────────┘
                                  │
                            ┌─────▼──────┐
                            │ Vercel Edge│
                            │  + PWA SW  │
                            └────────────┘
```

Every component falls back to LocalStorage when Supabase env vars are missing — the app **never breaks** when you fork it. That fallback is exactly how the live demo runs today.

Deep dive → [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)

## 🤖 How this was built

This entire app was built by **pairing with Claude (an AI coding assistant)** over a handful of focused sessions, while a human designer-developer drove the product direction.

That doesn't mean "prompted once and shipped." It means *thousands* of small judgment calls — scope cuts, naming, UX trade-offs, what to deepen vs ship — kept by the human, and the AI executed mechanical changes faster than typing them by hand.

The process is documented honestly in three companion docs:

| Doc | What's in it |
|---|---|
| **[`AI_BUILD_PROCESS.md`](./docs/AI_BUILD_PROCESS.md)** | Phase-by-phase build narrative. What the AI was good at, what it wasn't. Prompting techniques that worked. |
| **[`LESSONS_LEARNED.md`](./docs/LESSONS_LEARNED.md)** ⭐ | **7 production bugs as incident postmortems** — ESM/CJS conflicts, RLS infinite recursion, PostgREST quirks. Each with symptom → diagnosis → root cause → fix → transferable learning. |
| **[`DECISIONS.md`](./docs/DECISIONS.md)** | 11 ADRs covering the major technical trade-offs (Supabase over Firebase, RLS over server-side auth, optimistic UI, code splitting, ...). |

> 📖 **If you're evaluating this for hiring:** start with `LESSONS_LEARNED.md`. It's the most honest signal of how this person handles "the deploy is broken at 11pm" reality.

## 🧱 Tech stack

| Layer        | Choice                                                  | Why                                                                                  |
|--------------|---------------------------------------------------------|--------------------------------------------------------------------------------------|
| UI runtime   | **React 19** + **Vite**                                 | Fastest DX. Code splitting & lazy routes out of the box.                            |
| Language     | **TypeScript** (strict, `noUnusedLocals`, etc.)         | Catches the 80% of bugs that would surface in user testing.                          |
| Styling      | **Tailwind 3** (`dark:` class strategy)                 | Single source of truth for theming; dark mode without context-pumping.              |
| State        | React **Context** (Settings · Auth · Categories) + hooks | No Redux. The data is too small to justify it.                                       |
| Backend      | **Supabase** (Postgres + Auth + RLS) — design record, not deployed | Auth, DB, and RLS in one — chose this over Firebase for SQL familiarity.            |
| Charts       | **Recharts** (lazy-loaded)                              | Lazy import keeps initial bundle ~260 KB.                                            |
| PWA          | **vite-plugin-pwa** (Workbox)                            | Offline shell + auto-update.                                                         |
| Testing      | **Vitest** + GitHub Actions CI                          | Same toolchain as Vite; ESM-first; fast.                                             |
| Hosting      | **Vercel** (auto-deploy from `git push`)                | Free tier, instant cache invalidation, preview URLs.                                 |

## 🪓 Production war stories

Seven non-trivial bugs that only appeared after deploying. Each was diagnosed, root-caused, and shipped a fix:

| # | Symptom | Root cause | Fix |
|---|---|---|---|
| 1 | `exports is not defined in ES module scope` (Vercel) | `tsconfig.module: commonjs` while `package.json: "type": "module"` | Switch api tsconfig to `esnext` |
| 2 | `ERR_MODULE_NOT_FOUND` on relative imports | Node ESM requires `.js` extensions on relative imports | Append `.js` to all relative imports in TS source |
| 3 | Stripe SDK type errors after CJS→ESM switch | v22's `Stripe.Stripe.Event` not exposed in ESM build | Define lightweight `SubscriptionLike` types locally |
| 4 | `infinite recursion detected in policy for relation "household_members"` | RLS policy on `household_members` queried the same table in a subquery | `SECURITY DEFINER` helper function bypasses RLS for the lookup |
| 5 | `POST /households → 403 Forbidden` despite correct INSERT policy | PostgREST `INSERT-RETURNING` requires SELECT permission on the new row | Allow `owner_id = auth.uid()` in SELECT policy |
| 6 | Silent failure on `INSERT household_members` | RLS is default-deny — no INSERT policy meant the operation was silently rejected | Add explicit INSERT policy: user can add self to own household |
| 7 | `policy ... already exists` on schema re-run | Renamed policy was dropped under old name but created under new name | Drop policy under both names before CREATE |

**Full postmortems with diagnostic process and learnings → [`docs/LESSONS_LEARNED.md`](./docs/LESSONS_LEARNED.md)**

These aren't bugs in my code per se — they're bugs in my **understanding of the runtime environment**. Working through them taught me more than building the features did.

---

## 🧠 What's interesting in the code

A few spots worth a read:

- [`src/utils/scoring.ts`](./src/utils/scoring.ts) — 5-axis personality scoring, with entropy-based "balanced" axis and good/bad ratio injected as a 6th axis (`fulfilled`). Full coverage of all 5 types in [`scoring.test.ts`](./src/utils/scoring.test.ts).
- [`src/hooks/useTransactions.ts`](./src/hooks/useTransactions.ts) — Optimistic-UI hook that transparently switches between Supabase and LocalStorage, with one-time migration when a local user signs in.
- [`src/hooks/useRecurring.ts`](./src/hooks/useRecurring.ts) — Monthly recurring rules with retroactive catch-up (max 3 months) and day-of-month edge cases (Feb 30 → Feb 28).
- [`src/context/CategoriesContext.tsx`](./src/context/CategoriesContext.tsx) — Default + user-customized categories merged with override-by-label semantics. Pure `getCategoryMeta` accepts an optional customs map so [`diagnose()`](./src/utils/scoring.ts) stays a pure function.
- [`src/hooks/useUpdateChecker.ts`](./src/hooks/useUpdateChecker.ts) — Polls `/index.html` every 5 min, compares the JS bundle filename, and pops a "new version available" banner without a service worker push.

## 🛠️ Running locally

```bash
git clone https://github.com/yukijames25/worthit.git
cd worthit
npm install
npm run dev
```

That's it — opens at `http://localhost:5173` in **LocalStorage-only mode**.

To enable cloud sync (optional):

```bash
cp .env.example .env.local
# Edit .env.local with your Supabase URL + anon key
```

Then run [`supabase/schema.sql`](./supabase/schema.sql) in your Supabase SQL Editor and add Google OAuth in Authentication → Providers. Full walkthrough below.

### Other commands

```bash
npm test        # Run vitest
npm run build   # Production build (tsc + vite build + PWA precache)
npm run lint    # ESLint
```

## 🗂️ Project layout

```
src/
├── App.tsx                  # Shell + screen routing + auth gating
├── components/              # All UI components (no headless lib)
│   ├── StatementScreen.tsx  # Bank-statement-style transaction list
│   ├── AdviceScreen.tsx     # Recommendations + monthly chart
│   ├── ResultScreen.tsx     # Personality diagnosis
│   ├── SettingsScreen.tsx   # Account, theme, font, language, budget, data
│   ├── InputSheet.tsx       # Bottom-sheet add transaction modal
│   ├── CategoryManager.tsx  # User category editor (sheet)
│   ├── RecurringManager.tsx # Recurring rules editor (sheet)
│   ├── ImportPrompt.tsx     # CSV import confirmation
│   ├── MigrationPrompt.tsx  # First-login LocalStorage→cloud
│   └── UpdateBanner.tsx     # New version available
├── context/
│   ├── SettingsContext.tsx  # theme, fontScale, locale
│   ├── AuthContext.tsx      # Supabase session, Google sign-in
│   └── CategoriesContext.tsx# Defaults + customs, with getMeta
├── hooks/
│   ├── useTransactions.ts   # CRUD + Supabase sync + LocalStorage fallback
│   ├── useRecurring.ts      # Monthly auto-log scheduling
│   ├── useBudget.ts         # Monthly budget (LocalStorage)
│   └── useUpdateChecker.ts  # Polls for new deployments
├── i18n/
│   ├── translations.ts      # ja + en string tables
│   └── useTranslation.ts
├── lib/
│   └── supabase.ts          # Singleton client (null if env missing)
├── utils/
│   ├── scoring.ts           # Personality diagnosis (pure)
│   ├── advice.ts            # Category insights + recommendations
│   ├── period.ts            # Month boundaries + aggregation
│   ├── csv.ts               # Export + parse + dedup
│   ├── categories.ts        # Default presets + hash-based fallback
│   ├── personalities.ts     # Type definitions for the 5 archetypes
│   └── format.ts            # ¥ formatter, relative time, date keys
└── types/index.ts           # Core domain types
```

## 🗺️ Roadmap

| Phase | Status | Highlights |
|------:|--------|-----------|
| 1 | ✅ Shipped | Concept rebuild, dark mode, font scale, bank statement UI |
| 2 | ✅ Shipped | Supabase cloud sync, Google OAuth, migration prompt |
| 3 | ✅ Shipped | Monthly chart, budget tracker, CSV export, code splitting |
| 4 | ✅ Shipped | Custom categories, CSV import, recurring transactions, vitest |
| 5 | ✅ Shipped | PWA offline, i18n (ja/en), update banner, diagnosis verification |
| 6 | ✅ Shipped | **Stripe Pro tier (¥480/月)**, per-category budgets, 12-month chart, PDF reports |
| 7 | ✅ Shipped | **Receipt images** + **Subscription declutter** + tighter free-tier caps |
| 8 | ✅ Shipped | **Household sharing** (RLS rewrite) + **Notion auto-sync** |
| 9 | ✅ Shipped | **AI Personal FP** (Groq + Gemini, free 3/mo) |
| 10 | ✅ Dec 2026 | **Relaunched as a device-only demo**: server keys removed, `api/` excluded from deploy, cloud-only entry points hidden, legal pages shortened |
| ∞ | 💭 Maybe | Plaid bank link, voice input, recurring auto-classification |

## 📜 License

MIT. Use it, fork it, learn from it.

---

<div align="center">
Built by <a href="https://github.com/yukijames25">@yukijames25</a> · paired with <a href="https://claude.com/code">Claude Code</a>
</div>
