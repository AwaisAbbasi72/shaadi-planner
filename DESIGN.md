# Shaadi Planner: Design Direction (Atmospheric Editorial Glassmorphism)

This file overrides the visual parts of CLAUDE.md. Behaviour, data model and build steps in CLAUDE.md still apply.
Look at the reference images in `design/reference/` before changing any UI.

## 1. The vibe
- Editorial storybook art: warm, full-screen illustrated twilight backdrops (grain-shaded flat vector, no black outlines).
- Partiful-style expressiveness: huge, warm display headings for greetings, event names and countdowns.
- Apple-style glass: frosted translucent cards floating over the art, with data and forms kept highly legible.
- A friendly companion character that reacts to what the user is doing, without making the app childish or adding gamification clutter.
- `design/reference/home-mockup.png` is the target look for the home screen. Copy its feel (glass cards over the courtyard, big greeting, pill chips, floating pill tab bar), not its exact content. Its UI is drawn into the picture, so never use that file as a background.

## 2. Art assets (already in `public/art/`)
- `bg-courtyard-wide.webp` (1344x756): background for tablet, laptop and desktop. It has small glass shapes baked in on the left, which is fine under the overlay.
- `bg-courtyard-tall.webp` (425x756): background for phones in portrait.
- Choose between them with CSS media queries or `<picture>`, using `object-fit: cover`, fixed behind the content.
- Add a soft gradient overlay over the art (top: dusk maroon/slate at ~35%, bottom: ivory haze at ~25%) so cards and text stay readable.
- `companion-idle.webp`, `companion-celebrating.webp`, `companion-thinking.webp`, `companion-reassuring.webp` (512x512, round, transparent outside the circle).
- Keep everything WebP and lazy-load what is below the fold. Preload only the background used on first paint.

## 3. Colour and atmosphere tokens
- Maroon `#7A1F2B`, antique gold `#C9A24B`, ivory `#FBF6EE`, ink `#2A1A1F`, sage `#7B9B83`, dusty rose `#F3E4E5`, plus a velvety slate/teal dusk shadow (around `#2E3A46`).
- Ambient motion: a few slow floating gold sparkles, a gentle lantern-glow pulse, and slight parallax on the background when scrolling. Use only `transform` and `opacity` (GPU-friendly). With `prefers-reduced-motion: reduce`, turn all of it off.

## 4. Shape language and type
- Radii: cards and sheets 24–32px; chips, quick actions, buttons and the floating nav bar 9999px (pill). No sharp 90° corners.
- Display font: a warm, expressive serif from Google Fonts (for example Fraunces or Playfair Display), used with `clamp()` sizes for greetings, event titles and countdown numbers.
- UI font: the system sans-serif stack for body text, forms and numbers. Use `tabular-nums` for PKR amounts and countdowns.
- Pixel font (Silkscreen / Press Start 2P) stays only inside the layout planner.

## 5. Glass rules (readability first)
- Floating cards and nav: `backdrop-filter: blur(18px–24px) saturate(160%)`, a low-opacity warm tinted fill, and a 1px inner border `rgba(255,255,255,0.25)`.
- Forms, inputs, budget numbers, tables and long text sit on higher-opacity warm ivory/white surfaces (80–95% opacity). Text must meet WCAG AA contrast.
- Provide a solid fallback when `backdrop-filter` is unsupported or `prefers-reduced-transparency: reduce` is on.

## 6. `<ShaadiCompanion state="..." />`
One reusable component that shows the right image, with a small spring entrance and a crossfade between states.
- `idle`: welcome, home, landing.
- `celebrating`: RSVP received, task done, salami logged, setup finished. Add a short burst of gold sparkles.
- `thinking`: editing the budget, planning events, inside the setup questionnaire.
- `reassuring`: over budget, loan due soon, errors, empty states. Its message is gentle, never alarming.
Place it naturally: peeking over the greeting card on home, beside empty states, inside bottom sheets. Give each placement a short speech-bubble line in warm, friendly English. Alt text describes the mood, for example "Companion waving hello".

## 7. Explore first, questionnaire later
- A first-time visitor lands straight in a full **demo wedding** ("Ayesha & Hamza", groom's side, from CLAUDE.md) and can explore every tab freely.
- The demo data lives in code (`src/lib/demo.ts`) as a `WeddingBundle`, so it works without the database. Edits in demo mode stay in memory only. A small pill at the top says "Demo wedding" so it is never confused with real data.
- After the visitor has explored for a bit (about 25 seconds, or after opening 2 tabs, whichever comes first), show a glass bottom sheet with the companion (`idle`): "Ready to plan your own shaadi?" with two buttons, **Start my plan** (opens the setup questionnaire) and **Keep exploring** (closes it). Show it once per session. A permanent **Start my plan** pill button stays in the header so they can start any time.
- If this device already has a saved wedding, go to that wedding instead of the demo, and show "Continue planning" on the landing page.
- The questionnaire itself is a glass bottom sheet on phones and a centred glass dialog on tablet/desktop, with the `thinking` companion, one question per screen, a progress indicator, Back, and a way to close it without losing answers (keep a draft in localStorage).

## 8. Responsive on every screen
- Phones (from 360px): single column, floating pill tab bar at the bottom, touch targets at least 44px, safe-area insets respected.
- Tablets / iPad (768px+): two-column card grid, the tab bar can stay at the bottom or become a floating pill rail.
- Laptop and desktop (1024px+): a floating glass side rail for navigation, content in a centred grid with a max width around 1200px, the companion and greeting larger. No stretched full-width text lines.
- Test at 360, 390, 768, 1024 and 1440px widths, portrait and landscape. Nothing may overflow horizontally.

## 9. Exception
- The layout planner workspace has its own cosy look (section 10). No blur or glass on the planner canvas itself.

## 10. Layout planner: cosy isometric diorama (build Step 6)
Target look: `design/reference/planner-mockup.png`. Item art comes from `design/reference/planner-sprite-sheet.png`, already cut into separate transparent images in `public/planner/`.

**Sprites (already made, do not redraw them in code)**
- `public/planner/sprites.json` lists all 20 items: `id`, `label`, `src`, image size `px`, footprint `tilesW` x `tilesD` (1 tile = 2 ft), `seats`, `layer` (`floor` for rugs, `item` for normal items, `overhead` for fairy lights, which may overlap other items), and `rotateTo`.
- Rotate 90°: if `rotateTo` is set (chairs, rugs), swap to that sprite; otherwise mirror the sprite horizontally (`scaleX = -1`) and swap `tilesW` and `tilesD`.
- These sprites are illustrated, not true pixel art, so draw them with image smoothing ON. The "pixel" feel comes from the HUD, borders and the Silkscreen font.

**Grid and rendering (react-konva)**
- Keep the logic on a plain square grid (`x`, `y` in tiles, `rot` 0/90). Only the drawing is isometric: diamond floor tiles, screen position `sx = (x - y) * TW/2`, `sy = (x + y) * TH/2`, with `TW = 2 * TH`.
- Draw floor tiles first, then rugs, then items sorted by depth (`x + y` of their front corner), then fairy lights.
- Drag: convert the pointer back to grid coordinates, snap to whole tiles, keep items inside the venue, and show the footprint tinted sage (fits) or soft red (overlaps).
- Venue: rectangle or L-shape, sized from feet (converted to tiles). Draw it as a raised diorama floor with a low brick/ivory edge, floating over the twilight background. Ivory floor tiles for courtyard/hall, warm concrete for roof, sage grass for farmhouse, chosen from the event's `venue_type`.
- Pinch/scroll zoom and two-finger pan on phones. Fit-to-screen button.

**HUD (Silkscreen font, chunky rounded pixel borders, warm ivory panels)**
- Top bar: venue name, Undo, Redo, venue shape (Rectangle / L-shape) and size.
- Bottom-left card: seats placed vs RSVP headcount for this event (sage with a tick when enough, soft red when short) and area in sq ft.
- Buttons: Save and Export PNG (Konva `toDataURL`, pixelRatio 2).
- Item dock: horizontal scrollable palette of the sprites. Tap or drag one onto the floor to add it.
- When an item is selected: Rotate 90°, Duplicate, Delete.
- A small round `thinking` companion badge in a corner of the HUD with a hint line ("Tap an item to place it").

**Fallback if time runs short**
If isometric dragging is still buggy after about an hour, switch the same grid and data to a flat top-down view (sprites drawn smaller, centred on their footprint). The data model does not change, so nothing is lost.
