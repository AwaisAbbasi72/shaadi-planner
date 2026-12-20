# Guides, walkthrough, animated background and login (final polish)

DESIGN.md still applies. This replaces DESIGN.md section 6 (the single companion).

## 1. Two guide characters
- **Munna** (boy, maroon waistcoat): the guide for the **groom's side** and for the demo wedding.
- **Guddi** (girl, pink kurta): the guide for the **bride's side**.
- Pick the guide from `wedding.side`. Both appear together on the welcome / login page.
- Images are in `public/guides/<name>-<pose>.webp` (384x384, round, transparent outside the circle).

| Pose | When | Munna | Guddi |
|---|---|---|---|
| wave | first open, welcome banner | ✓ | ✓ |
| namaste | returning to dashboard or demo | ✓ | ✓ |
| celebrate | RSVP confirmed, invite sent, salami saved | ✓ | ✓ |
| excited | batch guests pasted, RSVP milestone | ✓ | ✓ |
| surprised | big salami gift, headcount spike | ✓ | ✓ |
| thinking | editing budget, tola rate, layout | ✓ | ✓ |
| reassuring | savings over 40% of income, loan due soon | ✓ | ✓ |
| relieved | expense settled, loan repaid, layout saved | ✓ | ✓ |
| thumbs_up | checklist / walkthrough step done | ✓ | use `celebrate` |
| curious | searching, empty states | ✓ | use `thinking` |
| blushing | couple names saved, kind RSVP note | ✓ | use `namaste` |
| sleepy | planning after 11 PM, or reduced-motion calm mode | ✓ | use `relieved` |

Build `<Guide pose="..." who="munna|guddi|auto" say="..." />` from the existing `ShaadiCompanion` (keep it as a thin wrapper so nothing breaks). A missing Guddi pose falls back as the table says. Map the old states: idle→wave, celebrating→celebrate, thinking→thinking, reassuring→reassuring.

## 2. Guided walkthrough (demo and first-time users)
- Starts automatically the first time someone opens the demo or their new plan; never again on that device once finished or skipped (localStorage). A "Show me around" button in the header restarts it.
- Each step: dim the whole screen (`rgba(20,16,24,0.62)`), cut a rounded spotlight around one real element (measure it with `getBoundingClientRect`, scroll it into view first), and show the guide beside it in a pointing pose with a speech bubble.
- Bubble: the guide's name, 1–2 short friendly lines, "Step X of N", **Back**, **Next** (last: "Let's plan!"), and **Skip tour** always visible. Escape skips; arrow keys move. Focus goes to the bubble; it is announced to screen readers.
- Steps (only for elements that exist on that screen size):
  1. Greeting card + countdown: "Salam! I'm Munna. This counts down to every function."
  2. Budget card: "Your budget, gold by tola and family loans live here."
  3. Guests tab: "Send WhatsApp invites and see who opened them and who's coming."
  4. Salami tab: "At the gate? Log every salami in seconds."
  5. Layout tab: "Plan the roof or courtyard with chairs, stage and fairy lights."
  6. "Start my plan" button (demo only): "Ready? Start your own plan here."
- Guide pose per step: wave → thinking → excited → surprised → curious → thumbs_up. Last step ends with celebrate.
- On phones the bubble sits above or below the spotlight, never covering it; on desktop beside it. Works at 360px.
- Reduced motion: no sliding, just fades.
- It replaces the 25-second "Ready to plan?" popup in the demo: the tour's last step does that job.

## 3. Animated background (all screens)
Keep the courtyard art and add slow moving parts, `transform`/`opacity` only:
- fairy-light twinkle: 10–14 small warm dots along the top that pulse at different speeds,
- 2–3 lantern glows that gently breathe,
- a few marigold petals drifting down and swaying (6–8 on screen, long durations),
- the existing gold sparkles,
- very slight parallax on scroll.
All of it stops with `prefers-reduced-motion: reduce`, and drops to half on small phones for speed.

## 4. Welcome / login page
- Both guides are on the welcome card: **Munna waving on the left, Guddi waving on the right**, each with a short speech bubble ("Salam! I'm Munna." / "And I'm Guddi! We'll guide you.").
- Buttons: **Start my plan**, **See the demo wedding**, and **I already have a plan** (no password: saved plans on this device, or paste a private link).
- Sign-up step 1 is "Whose side are you planning for?": two big cards, **Bride's side** with Guddi and **Groom's side** with Munna. After choosing, that guide leads the rest of the questions (thinking pose) and celebrates on the done screen.
