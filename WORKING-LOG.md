# AuraFrags — Working Log

Word-for-word conversation log. Newest entries appended at the bottom.

---

## Session — 2026-12-04

**User:** do you remember our last conversation regarding aurafrags project

**Assistant:** I don't have memory of previous conversations—each session starts fresh. But I can look at the project files to get up to speed. What were we working on?

**User:** ok check

**Assistant:** Here's where the AuraFrags project stands:

**What it is:** A static T-shirt design gallery site (`index.html`) for aurafrags.com, managed via a local Node dashboard (`dashboard.html` + `manage.js`, run by `Start-Dashboard.bat`).

**Recent work (last commits):**
- Synced designs via dashboard (latest: 2026-12-03 14:12)
- Show group/occasion discount tiers in the side skyscraper banner
- Fixed mobile gallery not showing (reveal threshold) + fallback
- Auto-renumber designs on delete (renames image files + fixes references)
- Dashboard auto-sync with GitHub on startup/before edits (multi-PC safe)
- Auto FTP/SFTP deploy to serverswp on push
- Side banner 2x width + replaceable from dashboard; per-design available/unavailable toggle

**Current state:** 58 designs, clean working tree, deploy workflows for both GitHub Pages and host FTP.

What would you like to work on?

**User:** from now on make working log file with our word to word conversation for me

**Assistant:** Created `WORKING-LOG.md`. From now on I'll append every message (yours and mine) word-for-word as we work.

**User:** in my dashboard add option for check design that after print on different color how it may look , like once i click on design a color pallet should open on side of picture and on clik of color background of picture should change just to see which color will suit design most  or we can set model picture when ever we click on design model picture will adapt that design and we can see how our design wil look after print on t shirt what do you say

**Assistant:** Good idea — and it's very doable, because your designs are flat graphics on a plain black/white background (not real shirt photos).

My plan:
- Click a design (or a new "🎨 Preview" button) → side panel/modal with the design shown large.
- Color swatches (black, white, navy, grey, maroon, olive, royal blue, etc.).
- Use CSS blend modes: `screen` for black-tee designs, `multiply` for white-tee designs. That turns the baked-in background into the chosen shirt color while keeping the artwork — a realistic, instant preview with zero uploads. Add a subtle fabric texture for realism.
- Optional "T-shirt model" toggle that drops the same composite onto an SVG t-shirt silhouette.

For a truly photoreal model (design on a shirt worn by a person), the images would need transparent backgrounds / background removal — heavier work. My recommendation: build the color-palette preview first (fast, no backend changes, works with your current images), then add the tee silhouette.

(Asked the user which scope to build.)

**User (choice):** do what is more realistic not virtual if need my help tell me i will provide

**Assistant:** Built a realistic photo-compositing preview in the dashboard.

- Click any design card image, or the new "🎨 Preview" button, to open a preview panel.
- Colour swatches on the side (black, white, navy, grey, maroon, olive, red, royal, forest, sand). Clicking one changes the shirt.
- The design is blended onto a real blank-tee photo using `screen` (black-tee designs) or `multiply` (white-tee designs), so the photo's fabric, folds and lighting show through the print.
- You can drag the design to position it, and adjust its size and opacity.
- To make it photoreal, I need real blank t-shirt photos from you, placed in `images/mockups/` named `tee-black.jpg`, `tee-white.jpg`, `tee-navy.jpg`, etc. (same angle/framing for every colour, ~1000px wide). Until then it falls back to a flat colour preview.
- Backend tweak: manage.js now safely serves nested image files so the mockup photos load.

Verified: `node --check manage.js` OK, dashboard inline JS parses OK.

**User:** [Google Images link for "tee model boy and girl"] can you check this link regarding our update or still you need from me

**Assistant:** Can't open it. Google image-search pages require JavaScript/CAPTCHA and return no usable image files to me, so I can't pull mockup photos from that link. Also random web photos can have copyright issues for a commercial site. Best: save the specific model/tee photos you want and send them to me (or drop them into the project), and I'll place them in `images/mockups/` with the right names.
