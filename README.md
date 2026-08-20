# TrustBridge — MVP (Solana)

A trust layer for getting work done with people you don't yet know: post a
project publicly (or invite someone directly), let applicants apply, lock
payment in a programmable escrow once you select someone, and keep a
tamper-resistant record of the work relationship — including a dispute
evidence trail if something goes wrong.

一个让「素未谋面的双方也能可信合作」的信任层：公开发布项目招募（或直接邀请
已认识的对象），任何人可以申请，挑选之后才把付款锁进可编程的 escrow，并留下
不可篡改的合作记录，包括发生纠纷时的证据留存。

**Program ID (Solana devnet):** `474Vx9pxjHozLRgR42nAk1AkawQ2takAPKQkmgQnQ3LR`

---

## 1. What this MVP actually does

| Capability | Status |
|---|---|
| Public project listings (no wallet required to browse) | ✅ |
| Apply to a listing with a short note | ✅ |
| Client reviews applicants and selects one — this is when payment locks into escrow | ✅ |
| Multi-position listings (e.g. hire 5 people for one project) | ✅ |
| Direct invite flow (skip the public listing if you already know who you're hiring) | ✅ |
| Milestone submission → approval → payment release | ✅ |
| Dispute flow: funds freeze, both parties submit evidence, timestamps recorded on-chain | ✅ |
| On-chain trust signal per address (completed / disputed count, computed live from public data) | ✅ |
| Embedded/social-login wallet, fiat on-ramp, stablecoin settlement | 🔲 Future work — see §7 |

---

## 2. Prerequisites

You only need **Node.js** — no Solana CLI, Anchor CLI, Rust, or Docker,
because the smart contract is already deployed. This project only *calls*
it over RPC.

1. **Node.js 20 LTS or newer**: https://nodejs.org
2. Verify: `node -v` and `npm -v` in a terminal
3. **Phantom wallet browser extension**: https://phantom.app (only needed if
   you want to post/apply/select — browsing works without it)

---

## 3. Set up the project

```bash
cd trustbridge-mvp-solana
npm install
npm run dev
```

Open **http://localhost:3000** — you'll land on **Browse Projects**, which
works even before connecting a wallet.

### RPC endpoint (optional but recommended)

The public devnet RPC (`api.devnet.solana.com`) gets rate-limited under
load. If you hit 429 errors or slow responses, get a free RPC endpoint
(e.g. from Helius: https://www.helius.dev) and add it to a `.env.local`
file in the project root:

```
NEXT_PUBLIC_RPC_ENDPOINT=https://devnet.helius-rpc.com/?api-key=YOUR_KEY
```

Restart `npm run dev` after adding or changing this file — Next.js only
reads environment variables at startup.

---

## 4. Getting your Phantom wallet ready for devnet testing

1. Phantom → Settings → Developer Settings → switch network to **Devnet**
2. Get free devnet SOL: https://faucet.solana.com
3. Click **"Select Wallet"** top-right on the site → Phantom → approve

---

## 5. Try the full flow

### Path A — Public marketplace

1. Connect Wallet A → **"+ Post a Project"** → fill in title, budget per
   position, number of positions → submit (this only publishes the
   listing; no funds are locked yet).
2. Switch to Wallet B (see "multiple Phantom accounts" below) → open the
   listing from **Browse** → submit an application with a short note.
3. Switch back to Wallet A → **My Activity → My Listings** → open the
   listing → you'll see the applicant with a live trust signal → click
   **Select**. This locks payment into escrow and creates an Agreement.
4. From here it's the same as Path B below: submit → approve/dispute.

### Path B — Direct invite

If you already know exactly who you're hiring, use **"Invite them
directly"** (linked from the Browse page footer) instead of posting a
public listing — same underlying Agreement/Escrow/Dispute mechanics.

### Multiple Phantom accounts for testing

Phantom lets you add more than one account under the same seed phrase:
account name → **Add / Connect Wallet → Create a new account**. Switch
between them to test different roles (client vs. applicant) without
installing a second wallet.

⚠️ Phantom doesn't always notify a connected site when you switch accounts
in the extension. If the site still shows your old address after
switching, **disconnect and reconnect the wallet** on the site.

---

## 6. Project structure

```
trustbridge-mvp-solana/
├── app/
│   ├── layout.tsx                  # Root layout — wallet provider + navbar
│   ├── page.tsx                    # Browse Projects (public, no wallet required)
│   ├── globals.css                 # All styling — plain CSS, no Tailwind
│   ├── activity/page.tsx           # My Activity: Listings / Applications / Agreements tabs
│   ├── listings/
│   │   ├── create/page.tsx         # Post a Project form
│   │   └── [pda]/page.tsx          # Listing detail — apply, or (if owner) review & select
│   └── agreements/
│       ├── create/page.tsx         # Direct-invite Create Agreement
│       └── [pda]/page.tsx          # Agreement detail — role + status driven actions
├── components/
│   ├── WalletContextProvider.tsx   # Solana wallet-adapter setup
│   ├── Navbar.tsx                  # Top bar: Browse / My Activity / wallet button
│   ├── StatusBadge.tsx             # Agreement / Listing / Application status pills
│   └── TrustChip.tsx               # On-chain "completed / disputed" trust signal
├── lib/
│   ├── constants.ts                 # PROGRAM_ID, RPC endpoint, PDA seed strings
│   ├── idl.json                     # Anchor IDL — describes the contract to the frontend
│   ├── program.ts                   # PDA derivation, Program setup, fetch helpers, retry logic
│   ├── types.ts                     # TypeScript types mirroring on-chain accounts
│   └── useProgram.ts                # React hook: get a ready-to-use Program instance
└── README.md
```

---

## 7. Future work

These are deliberately **not** in the current MVP — they're the roadmap,
not gaps in what's built:

### Web2-friendly onboarding
Right now, using TrustBridge to post or apply requires a Phantom wallet and
devnet SOL — fine for this prototype, but a real barrier for the actual
target users (Malaysian SMEs, agencies, freelancers). The long-term vision:

- **Social login** (e.g. sign up with Google) that transparently creates an
  embedded wallet behind the scenes — the user never sees "seed phrase" or
  "gas fee."
- **Familiar payment methods** — credit card, online banking, or Touch 'n
  Go eWallet top-up — converted behind the scenes into an on-chain balance.
- **A Malaysia-recognised stablecoin as the settlement asset**, rather than
  native SOL, so the value locked in escrow doesn't carry crypto price
  volatility. **As of this writing, no officially recognised Malaysian
  stablecoin exists yet** — this is a forward-looking assumption, not
  something being integrated today. If/when one becomes available,
  TrustBridge's escrow logic would settle in that asset instead of SOL,
  keeping the on-chain trust mechanism (agreement → escrow → dispute
  evidence) unchanged.

### Verified work history & reputation
The current trust signal (completed/disputed count) is computed live from
public agreement data with no extra infrastructure. A fuller version would
track structured work history and let it travel with a worker across
clients — a bi-directional trust layer between talent and companies.

### Milestone-level partial payments
The MVP releases the full agreement amount on a single approval. Splitting
payment across individual milestones (as originally scoped) is a
reasonable next iteration once the core trust mechanics are validated.

---

## 8. Why no backend / API?

TrustBridge doesn't have (or need) its own backend server, database, or
REST/GraphQL API. The frontend talks **directly to Solana** via RPC — the
blockchain itself is the "backend." Listings, Applications, and Agreements
are all public on-chain accounts; the Browse page reads them with a
read-only connection, no wallet or backend required.

---

## 9. Demo data on devnet

Several listings, applications, and agreements already exist on devnet
from development and testing — including a fully completed agreement, an
open multi-position listing, and a dispute case with evidence from both
sides. These are permanent on-chain records, not seeded by the frontend —
opening Browse on a fresh machine with no wallet connected will show them.

---

## 10. Troubleshooting

| Problem | Likely fix |
|---|---|
| `npm install` fails | Node.js must be 20+. Delete `node_modules` and `package-lock.json`, retry. |
| Browse page shows "Could not load projects" | RPC rate-limited — set up `NEXT_PUBLIC_RPC_ENDPOINT` per §3. |
| "insufficient lamports" when posting or selecting | Your wallet needs more devnet SOL — see §4. |
| Transaction fails with "Blockhash not found" | A transient RPC/wallet sync issue — the app automatically retries 3 times; if it still fails, wait a moment and try again. This is a known devnet reliability issue, not a bug in the contract logic (all 11 instructions are tested and passing on Playground). |
| Trust signal always shows "No history yet" | Expected for a brand-new address — it only counts *paid* agreements on this program. |
| `npm run dev` says port 3000 already in use | Run `npm run dev -- -p 3001` instead. |