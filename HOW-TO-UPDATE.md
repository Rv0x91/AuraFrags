# AuraFrags — How To Manage The Site

The easiest way to add / delete / update designs is the **Design Manager dashboard**.
It also publishes your changes to Git (and thus your live site) in one click.

---

## 🚀 One-time setup

1. Install **Node.js** (once): https://nodejs.org  (LTS version).
2. That's it. No other installs needed.

---

## 🖥️ Open the dashboard

Double-click **`Start-Dashboard.bat`** in this folder.

- A browser window opens at `http://localhost:4173`
- The header has **↗ Preview site** (the shop) and **◐ Background Studio** (image tool)
- Keep the black command window open while you work
- Close it (or press `Ctrl + C`) when you're done

---

## ➕ Add a new design

1. In the dashboard, **choose or drag an image** (JPG / PNG / WEBP, max 25MB).
2. Pick the **T-shirt color** (Black or White).
3. Click **Add to gallery**.

The image is saved as `images/design-NN.jpg` and added to `assets/js/data.js` automatically.
All counters and product grids across the site update by themselves.

## 🗑️ Delete a design

Click **Delete** on any design card. This removes it from the gallery **and** deletes the image file.

The remaining designs are **automatically renumbered** (`01, 02, 03 …`) and their image
files renamed to match — so deleting #3 makes the old #4 become #3, with no gaps.
Featured banner images and the WhatsApp "Design #NN" links are updated to the new numbers too.

## ↔️ Change a design's color

Click the **↔ black / white** button on a card to switch which shirt it shows on.

## ✅ Mark a design available / unavailable

Each design card has a green **Available** badge and a **Mark unavailable** button.
Click it to flip between:

- **Available** — customers can order it.
- **Unavailable** — the website shows a **SOLD OUT** overlay and the order button is disabled.

Click **✓ Mark available** to put it back on sale.

## 🖼️ Change the side banner image

In the left panel under **Side banner image**, click **Replace banner image**,
choose a tall/vertical photo (about 600×1160), and the site updates automatically.

---

## ◐ Background Studio (remove backgrounds → transparent PNG)

The dashboard includes **Aura Background Studio** to turn photos/logos into print-ready
transparent PNGs. Everything runs locally in your browser — images are never uploaded.

**Open it:** dashboard header → **◐ Background Studio** (or `http://localhost:4173/studio.html`).
Keep the dashboard server running — the studio uses it to load its processing worker.

**Basic use**
1. **Open image** or drag a PNG, JPG or WEBP into the window.
2. Pick a removal mode:
   - **Magic wand** — click the background; only the connected area is selected.
   - **Color range** — click one or more background colours; matching pixels everywhere are selected.
3. Drag **Tolerance** until the area to remove is highlighted lime.
4. Fix the selection with **Replace / Add / Subtract**, **Invert** or **Clear**.
5. Set **Edge smoothing**:
   - **Smoothness** — softens jagged/noisy edges (start with 2–4).
   - **Shrink / expand** — negative keeps more subject, positive removes more fringe.
   - **Clean speckles** — removes isolated noise dots.
   - **Decontaminate colour halo** — removes white/green fringe.
6. Click **Remove & smooth**. Use **Undo / Redo** or **Reset** anytime.
7. **Hold to compare** shows the original for reference.
8. **Export PNG** downloads a transparent PNG at original resolution.
9. Upload that PNG using the normal **Add a new design** flow.

**Tips**
- Flat white / black / green backgrounds work best with **Magic wand** + a higher tolerance.
- Thin logos: keep **Smoothness** low and use **Shrink −1/−2** so edges aren't eaten.
- Leftover specks: turn on **Clean speckles**; recover mistakes with **Undo**.
- The checkerboard is preview only — exported PNGs are genuinely transparent.

> AI removal for complex photos and the eraser/restore brush are **not built yet** —
> the AI button stays disabled until the local model is integrated (no fake features).

---

## 🚀 Publish (update the live site)

1. Make all your changes in the dashboard.
2. Click **Publish to site** (top right).
3. It runs `git add`, `git commit` and `git push` for you.
4. GitHub Actions then auto-uploads to your hosting — **aurafrags.com** updates in ~1 minute.

The dashboard **auto-syncs** (`git pull --rebase`) when it starts and before every
change/publish, so it is safe to work from more than one PC.

> If publishing fails, check the log in the dashboard. It usually means Git is not
> logged in, or the FTP unlock in StackCP has expired (re-unlock it for 28 days).

---

## ✍️ Edit text, prices & phone number (manual)

- **Prices & delivery:** edit `assets/js/store.js` (`PRICE`, `SHIP_FEE`, `FREE_SHIP_OVER`).
- **WhatsApp number:** edit `WA` in `assets/js/store.js` (country code, no `+` or spaces).
  Also update the direct `wa.me/923396255508` links in the `.html` pages if you change it.
- **Page text, story, reviews, FAQ, policies:** edit the matching `.html` file
  (`index.html`, `about.html`, `policies.html`, etc.).
- **Site colours / theme:** use the dashboard's **Site theme** panel (saves to `assets/css/brand.css`).

---

## 🖼️ Manual add (without the dashboard)

Only if you prefer editing by hand:

1. Put your image in `images/` named like `design-87.jpg`.
2. In `assets/js/data.js`, find `const DESIGNS=[` and add:
   ```js
   {id:'87',bg:'black'},
   ```
   (`bg` is `black` or `white`.) Counters and grids update automatically.

---

## 💻 Using another PC (home / office)

The live site and auto-deploy live in the cloud (GitHub + your hosting), so they work
from any PC. To use the **dashboard** on another computer:

1. Install **Node.js**.
2. Clone the project once:
   ```bash
   git clone https://github.com/Rv0x91/AuraFrags.git
   ```
3. Log in to GitHub once: `gh auth login`
4. Double-click **`Start-Dashboard.bat`**.

It auto-pulls the latest changes on startup, so both PCs stay in sync.

---

## 🌐 First-time Git setup (once)

If `Publish` complains, run these in this folder once:

```bash
git init
git remote add origin https://github.com/USERNAME/REPO.git
git branch -M main
```

After that, the dashboard's **Publish to site** button handles everything.
