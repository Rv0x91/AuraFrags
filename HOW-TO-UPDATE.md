# AuraFrags Website – How To Update Guide

## 📁 Folder Structure
```
AuraFrags/
├── index.html        ← Main website file (upload this to your hosting)
├── images/           ← Put all your T-shirt design photos here
│   ├── design1.jpg
│   ├── design2.jpg
│   └── ...
└── HOW-TO-UPDATE.md  ← This guide
```

---

## 📱 Step 1 — Add Your WhatsApp Number

Open `index.html` in Notepad (right-click → Open with → Notepad).

Press **Ctrl+H** (Find & Replace):
- Find:    `923XXXXXXXXX`
- Replace: `923001234567`  ← your actual number with country code, no + or spaces

Click "Replace All". Save the file.

> Example: If your number is 0300-1234567, enter: 923001234567

---

## 🖼️ Step 2 — Add Your Own Design Photos

1. Take photos of your T-shirt designs (or get product mockup images)
2. Save them inside the `images/` folder
3. Name them simply: `design1.jpg`, `design2.jpg` etc.

Then in `index.html`, find this comment inside a card:
```html
<!-- Replace src with your image: <img src="images/design1.jpg" alt="Design Name"> -->
<div class="placeholder-art">🌆</div>
```

Replace those two lines with:
```html
<img src="images/design1.jpg" alt="Streetwear City Graphic">
```

---

## ➕ Step 3 — Add a New Design Card

Copy this block and paste it inside the `<div class="grid" id="designGrid">` section:

```html
<div class="card" data-category="graphic">
  <div class="card-img">
    <img src="images/YOUR-IMAGE.jpg" alt="Your Design Name">
    <span class="card-badge new">New</span>
    <span class="price-tag">Rs. 850</span>
  </div>
  <div class="card-body">
    <div class="card-title">Your Design Name</div>
    <div class="card-desc">Short description of this design.</div>
    <div class="card-tags">
      <span class="tag">Graphic</span>
      <span class="tag">Unisex</span>
      <span class="tag">S–XXL</span>
    </div>
    <div class="card-footer">
      <a class="btn-sm wa" href="https://wa.me/923XXXXXXXXX?text=Hi%2C%20I%20want%20to%20order%20YOUR%20DESIGN!" target="_blank">
        📲 Order
      </a>
      <button class="btn-sm info" onclick="showDetails('Your Design Name', 'Full description here.', 'Rs. 850')">
        ℹ️ Info
      </button>
    </div>
  </div>
</div>
```

**data-category options:** `graphic` | `plain` | `quote` | `couple` | `custom`

---

## 🌐 Step 4 — Upload to Your Hosting

1. Login to your hosting control panel (cPanel, Plesk, etc.)
2. Go to **File Manager**
3. Open the `public_html` folder (or `www` folder)
4. Upload:
   - `index.html`
   - The entire `images/` folder
5. Visit your domain — your website is live! ✅

---

## 📷 Step 5 — Generate QR Code for Panaflex

1. Go to: **https://qr.io** or **https://www.qrcode-monkey.com**
2. Enter your website URL (e.g. `https://yourdomain.com`)
3. Customize color (use your brand color: orange #ff6b35)
4. Download as **PNG** at high resolution (minimum 1000×1000 px)
5. Give this PNG to your panaflex/banner designer

> 💡 Tip: Add text near the QR code on the banner:
> "Scan to browse designs & order" or "اسکین کریں اور ڈیزائن دیکھیں"

---

## 📞 Step 6 — Update Contact Info

In `index.html`, search for `[Your City, Pakistan]` and replace with your actual city.
Search for `0300-XXXXXXX` and replace with your phone number.

---

## 🎨 Change Brand Color

The orange color is `#ff6b35`. To change it, press Ctrl+H in Notepad:
- Find:    `#ff6b35`
- Replace: your color code (e.g. `#3498db` for blue)

Click Replace All and save.
