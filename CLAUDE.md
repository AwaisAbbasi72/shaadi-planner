# Shaadi Planner: Banao Express build

Deadline: **Sun 20 Dec 2026, 10 PM PKT**. Aim to submit by **8 PM**.
Rules: the app must open from a link in a browser. AI tools allowed. No code from before Thu 17 Dec 10 PM.

> **DESIGN.md overrides the design sections of this file** ("Design: app UI", "Layout planner: pixel-art style", fonts and palette). Behaviour, data model and build order here still apply.

## How to work with me (Claude Code)
- Do ONE build step at a time (see "Build order"). Stop when the step is done, deployed and working, and tell me what to test.
- Keep changes small and focused. Don't refactor working code unless asked.
- Use the `apple-design` skill for all general app UI (springs, sheets, typography, materials).
- The **layout planner** is the one exception: it uses a **pixel-art** style (see "Layout planner").
- Never commit secrets. `.env` / `.env.local` must be in `.gitignore`.
- Explain any terminal command you need me to run. I'm on Windows (CMD) and new to this.

## What we're building
A mobile-first web app (PWA) that helps a Pakistani family plan a wedding from ONE side (bride's or groom's):
1. Event setup with live countdowns
2. Budget with savings plan, gold by tola, and loans from family
3. WhatsApp invitation cards per event, with RSVP headcount and opened/unopened tracking
4. Salami (gift money) ledger for the person collecting at the gate
5. A 2D pixel-art layout planner for events at home: roof, street, courtyard, farmhouse

Hard rules:
- **Zero cost.** Free tiers only. No paid APIs. **No AI/LLM calls in the app.**
- **Runs on any device.** Works on a cheap Android in Chrome, iPhone Safari and desktop. Test at 360px width.
- **Deploy early and often.** The live URL is the deliverable.

## Stack
- Vite + React + TypeScript + Tailwind CSS + React Router
- `motion` (Motion for React) for springs and gestures, per the apple-design skill
- Supabase free tier: Postgres + Row Level Security + RPC functions. No Supabase Auth.
- `react-konva` for the layout planner (canvas, drag, rotate, touch)
- `date-fns` for countdowns
- `vite-plugin-pwa` for an installable app and offline shell
- Hosting: Vercel (free), deployed from GitHub. Env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- Fonts: system-ui stack for app UI (Apple style); `Silkscreen` or `Press Start 2P` (Google Fonts) ONLY inside the layout planner; `Noto Nastaliq Urdu` for optional Urdu lines on cards

## Access model (no login)
- Creating a wedding generates random tokens with `crypto.randomUUID()`:
  - `admin_token` → planner's private link `/w/:adminToken`. Also save it in localStorage and show a "Save this link" banner.
  - each invite gets an `invite_token` → public card link `/i/:inviteToken`
- RLS ON for every table, with no direct anon table access. All reads/writes go through `SECURITY DEFINER` RPC functions that check the token.
- Never expose `admin_token` or other guests' data on guest pages.

## Data model (write SQL in `supabase/schema.sql`)
```
weddings(id uuid pk, admin_token text unique, side text check (side in ('bride','groom')),
         couple_names text, city text, total_budget numeric, monthly_income numeric null,
         saved_so_far numeric default 0, gold_rate_per_tola numeric null, created_at timestamptz default now())

events(id uuid pk, wedding_id uuid fk, name text, starts_at timestamptz, venue text,
       venue_type text check (venue_type in ('hall','home','roof','street','farmhouse','other')), sort int)

budget_items(id uuid pk, wedding_id uuid fk, event_id uuid null fk,
             category text,  -- clothes_bride, clothes_groom, jewellery_gold, food_menu, venue, decor,
                             -- photography, dowry, gifts, transport, mehndi_items, other
             label text, planned numeric, spent numeric default 0, gold_tola numeric null)
             -- if gold_tola set: planned = gold_tola * weddings.gold_rate_per_tola

loans(id uuid pk, wedding_id uuid fk, lender_name text, amount numeric,
      taken_on date, due_on date, repaid numeric default 0, note text)

guests(id uuid pk, wedding_id uuid fk, name text, phone text null, family_group text null)

invites(id uuid pk, guest_id uuid fk, event_id uuid fk, invite_token text unique,
        template text default 'classic', first_opened_at timestamptz null, open_count int default 0,
        rsvp_status text null check (rsvp_status in ('yes','no','maybe')),
        rsvp_count int null, rsvp_note text null, rsvp_at timestamptz null)

salami(id uuid pk, wedding_id uuid fk, event_id uuid null fk, giver_name text,
       amount numeric, relation text null, received_at timestamptz default now(), note text null)

layouts(id uuid pk, event_id uuid fk unique, shape jsonb, items jsonb, updated_at timestamptz)
```

RPC functions:
- `create_wedding(payload jsonb) returns text` (the admin_token)
- `get_wedding(p_admin_token)`: wedding + events + budget + loans + guests + invite stats + salami
- `upsert_*` / `delete_*` per table, each taking `p_admin_token`
- `get_invite(p_invite_token)`: couple names, event name/time/venue, template, guest name, current RSVP. No admin data.
- `mark_invite_opened(p_invite_token)`: set `first_opened_at` if null, `open_count += 1`
- `submit_rsvp(p_invite_token, status, count, note)`

**Opened-tracking gotcha:** WhatsApp's link-preview crawler fetches the URL but doesn't run JavaScript.
Call `mark_invite_opened` only from client-side JS after the card renders, never on the HTML request.

## Gold rate
- Manual field "Gold rate per tola (24K)" with a "Check today's rate on Sarafa.pk" link to https://sarafa.pk/en/
- Optional later: if I get a Sarafa.pk API key, fetch it in a Vercel serverless function (key in env vars, never in the browser), cache it for 1 hour, and show "Rates: Sarafa.pk". The manual override always stays.

## Screens
1. **Landing `/`**: one-line pitch, "Plan your shaadi" button, "See demo wedding" button (pre-seeded demo).
2. **Setup `/new`** (step-by-step sheet flow): side → couple names → events (chips: Dholki, Mayun, Mehndi, Nikkah, Baraat, Walima + custom) with date/time/venue type → total budget → optional income and savings → optional gold rate.
3. **Dashboard `/w/:adminToken`**: live countdown per event (months / days / hours / minutes), budget ring (planned vs spent), invite stats (invited / opened / unopened / coming headcount), salami total, loans due soon.
4. **Budget**: items grouped by category and event; gold entered in tola; savings plan:
   `months_left` until first event, `per_month = (total_budget - saved_so_far) / months_left`;
   if income given, show % of income with a gentle warning above 40%.
5. **Loans**: lender, amount, due date, repaid; "due in X days" badges, sorted by due date.
6. **Guests & invites**: paste names (one per line), assign to events, generate links,
   "Send on WhatsApp" per guest → `https://wa.me/?text=<encoded message + link>`; filters: opened / unopened / coming / not coming.
7. **Invite card `/i/:inviteToken`** (public): animated card for that event with the guest's name ("Dear Khalid Uncle & family"),
   countdown, venue + "Open in Maps", RSVP form (coming yes/no/maybe, how many people, note).
   Two templates: `classic` (maroon & gold) and `floral` (pastel).
8. **Salami**: fast-entry mode for the person at the gate: big name field + big numeric keypad, one tap to save,
   running total on top, searchable list, CSV export, "share summary" to WhatsApp.
9. **Layout planner** (events with venue_type home / roof / street / farmhouse): see below.

## Design: app UI (apple-design skill)
- Mobile-first; bottom tab bar on mobile; translucent (backdrop-filter) tab bar and headers, content scrolls under.
- Springs for sheets, cards and taps: default bounce 0; small bounce only after a flick. Feedback on pointer-down.
- Respect `prefers-reduced-motion` and `prefers-reduced-transparency`.
- Palette: maroon #7A1F2B, gold #C9A24B, ivory #FBF6EE, ink #2A1A1F. Rounded cards, soft shadows.
- Money as PKR with separators (Rs 1,250,000). Countdown digits use tabular numbers.
- Min tap target 44px. Large, clear type; tight tracking on big headings.

## Layout planner: pixel-art style
Look and feel: a cosy 2D top-down pixel game (think Stardew Valley / Habbo-style tiles), used to plan seating.
- **Grid:** 1 tile = 16px sprite = 2 ft in real life. Render at integer zoom (2x/3x/4x). Everything snaps to tiles.
- **Crisp pixels:** draw sprites at native size and scale up with nearest-neighbour. Set `imageSmoothingEnabled = false`
  on the Konva layers and `image-rendering: pixelated` on the canvas.
- **No image assets needed:** define each sprite in code as a small palette + 16x16 (or 32x16) character map, render it once
  to an offscreen canvas, then use it as a Konva Image.
- **Area shape:** rectangle, L-shape, or free polygon (tap tiles to add corners). Floor tiles by venue type:
  roof = grey concrete, street = dark asphalt with a kerb, courtyard/home = brick, farmhouse = grass.
  Outside the area is dimmed / not placeable.
- **Palette of items (pixel sprites):** chair, round table (8 seats), long table, sofa, stage (2x4 tiles), DJ booth,
  fairy lights (glowing tile), partition wall (male / female sections, labelled), entrance gate, food counter,
  obstructions (water tank, stairs, pillar, tree).
- **Interactions:** drag from palette, drag to move, tap to select, rotate 90°, duplicate, delete; pinch-zoom and pan on touch;
  wheel zoom on desktop; undo / redo.
- **HUD in pixel style** (Silkscreen font, chunky borders): seat count vs expected headcount from RSVPs
  (green if enough, red if short), area size in ft, a tiny "chunky click" sound on place (optional, off by default).
- Save to `layouts` as JSON (shape + items with tile x/y/rotation). Export PNG.
- The rest of the app stays Apple-style; the planner screen switches to the pixel look when opened.

## Demo data (must exist before judging)
Seed "Ayesha & Hamza" (groom's side): Mehndi, Baraat, Walima, Dholki with real future dates; ~40 guests;
invites with a mix of opened / unopened / RSVP'd; 20 salami entries; 3 loans; a filled budget with gold in tola;
one L-shaped roof layout with stage, partition, lights and 60 chairs. "See demo wedding" on the landing page opens it.

## Build order (deploy after each step)
1. Scaffold Vite + React + TS + Tailwind + Router + PWA; push to GitHub; confirm the Vercel deploy works.
2. Supabase schema + RLS + RPCs. Setup flow + dashboard with live countdowns.
3. Guests, invite links, WhatsApp send, public invite card, opened tracking, RSVP. ← core of the demo
4. Budget + savings plan + gold by tola + loans.
5. Salami fast-entry ledger + CSV export.
6. Pixel-art layout planner.
7. Demo seed, polish, phone testing, Lighthouse pass.

## Cut list if behind (in this order)
Free-polygon shape (keep rectangle + L) → sound → floral template → CSV export → loans tab (fold into budget) → layout planner.
Never cut: invite cards + RSVP + opened tracking, countdown dashboard, demo wedding.

## Out of scope
Live gold API (unless a free key arrives), desktop OS widgets (PWA install instead), login, payments, AI features, card editor.
