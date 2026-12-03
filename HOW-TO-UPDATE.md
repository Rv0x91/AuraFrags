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
- Keep the black command window open while you work
- Close it (or press `Ctrl + C`) when you're done

---

## ➕ Add a new design

1. In the dashboard, **choose or drag an image** (JPG / PNG / WEBP, max 25MB).
2. Pick the **T-shirt color** (Black or White).
3. Click **Add to gallery**.

The image is saved as `images/design-NN.jpg` and added to `index.html` automatically.
All counters (61, 33, 28, etc.) update on the website by themselves.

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

Open `index.html` in any text editor:

- **Prices:** search for `1,499`, `2,799`, `1,199` and update them.
- **Deal banner:** search for `Flat Rs. 400` to change the launch deal.
- **WhatsApp number:** search for `923396255508` and replace with your number
  (country code, no `+` or spaces).
- **Occasion discounts / reviews / FAQ:** edit the matching sections directly.

---

## 🖼️ Manual add (without the dashboard)

Only if you prefer editing by hand:

1. Put your image in `images/` named like `design-87.jpg`.
2. In `index.html`, find `const DESIGNS=[` and add:
   ```js
   {id:'87',bg:'black'},
   ```
   (`bg` is `black` or `white`.) Counters update automatically.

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
