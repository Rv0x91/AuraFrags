/* ===================================================================
   AuraFrags storefront core — shared across all pages.
   Requires data.js (DESIGNS) loaded first.
   =================================================================== */
const WA = '923396255508';
const SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
const PRICE = 1499;
const PACK_PRICE = 2799;
const SHIP_FEE = 200;
const FREE_SHIP_OVER = 3000;
const CART_KEY = 'aurafrags_cart_v1';

const money = n => 'Rs. ' + Number(n || 0).toLocaleString('en-US');
const imgSrc = d => d.f ? 'images/' + d.f : 'images/design-' + d.id + '.jpg';
const productName = d => 'AuraFrags Tee — Nº ' + d.id;
const colorLabel = d => d.bg === 'white' ? 'Ivory' : 'Noir';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const findDesign = id => (typeof DESIGNS !== 'undefined' ? DESIGNS.find(d => d.id === String(id)) : null);
const waLink = text => 'https://wa.me/' + WA + '?text=' + encodeURIComponent(text);

/* ---------- cart ---------- */
function readCart() {
  try { const a = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); return Array.isArray(a) ? a : []; }
  catch { return []; }
}
function writeCart(items) {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  updateCartBadges();
}
function addToCart(id, size, color, qty) {
  const d = findDesign(id);
  if (!d || d.out) return false;
  qty = Math.max(1, parseInt(qty, 10) || 1);
  size = size || 'M';
  color = color || d.bg;
  const items = readCart();
  const hit = items.find(i => i.id === String(id) && i.size === size && i.color === color);
  if (hit) hit.qty += qty;
  else items.push({ id: String(id), size, color, qty });
  writeCart(items);
  toast('Added to bag — ' + productName(d));
  return true;
}
function updateQty(idx, qty) {
  const items = readCart();
  if (!items[idx]) return;
  qty = parseInt(qty, 10) || 0;
  if (qty <= 0) items.splice(idx, 1);
  else items[idx].qty = qty;
  writeCart(items);
}
function removeItem(idx) {
  const items = readCart();
  items.splice(idx, 1);
  writeCart(items);
}
function clearCart() { writeCart([]); }
function cartCount() { return readCart().reduce((n, i) => n + i.qty, 0); }
function cartSubtotal() { return readCart().reduce((n, i) => n + i.qty * PRICE, 0); }
function shippingFor(sub) { return sub === 0 || sub >= FREE_SHIP_OVER ? 0 : SHIP_FEE; }
function cartTotal() { const s = cartSubtotal(); return s + shippingFor(s); }
function updateCartBadges() {
  const n = cartCount();
  document.querySelectorAll('[data-cart-count]').forEach(el => {
    el.textContent = n;
    el.hidden = n === 0;
  });
}

/* ---------- toast ---------- */
let _toastTimer;
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- product card ---------- */
function productCardHTML(d) {
  const sold = !!d.out;
  const tag = sold
    ? '<span class="pcard-tag sold">Sold out</span>'
    : '<span class="pcard-tag sale">Rs. 400 off</span>';
  const addBtn = sold
    ? ''
    : `<button class="pcard-add" type="button" title="Add to bag" aria-label="Add ${esc(productName(d))} to bag" data-add="${d.id}">+</button>`;
  return `<article class="pcard" data-id="${d.id}">
    <div class="pcard-media">
      <a href="product.html?id=${d.id}" aria-label="${esc(productName(d))}">
        <img src="${imgSrc(d)}" alt="${esc(productName(d))}" loading="lazy"/>
      </a>
      ${tag}${addBtn}
    </div>
    <div class="pcard-body">
      <a href="product.html?id=${d.id}"><div class="pcard-name">${esc(productName(d))}</div></a>
      <div class="pcard-meta">
        <span class="pcard-price">${money(PRICE)} <s>${money(1899)}</s></span>
        <span class="pcard-color">${colorLabel(d)}</span>
      </div>
    </div>
  </article>`;
}
function renderProductGrid(container, designs) {
  if (!container) return;
  container.innerHTML = designs.length
    ? designs.map(productCardHTML).join('')
    : '<p class="note" style="grid-column:1/-1;padding:2rem 0">No designs match this view yet.</p>';
}
function initQuickAdd() {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-add]');
    if (!b) return;
    e.preventDefault();
    const d = findDesign(b.getAttribute('data-add'));
    if (d) addToCart(d.id, 'M', d.bg, 1);
  });
}

/* ---------- nav / search / drawer ---------- */
function initChrome() {
  const drawer = document.getElementById('drawer');
  const openD = document.querySelectorAll('[data-open-drawer]');
  const closeD = document.querySelectorAll('[data-close-drawer]');
  openD.forEach(b => b.addEventListener('click', () => drawer && drawer.classList.add('open')));
  closeD.forEach(b => b.addEventListener('click', () => drawer && drawer.classList.remove('open')));

  const search = document.getElementById('searchOverlay');
  const openS = document.querySelectorAll('[data-open-search]');
  const closeS = document.querySelectorAll('[data-close-search]');
  const input = document.getElementById('searchInput');
  openS.forEach(b => b.addEventListener('click', () => { search && search.classList.add('open'); setTimeout(() => input && input.focus(), 60); }));
  closeS.forEach(b => b.addEventListener('click', () => search && search.classList.remove('open')));

  if (search) {
    const searchForm = search.querySelector('form');
    if (searchForm) searchForm.addEventListener('submit', e => {
      e.preventDefault();
      const q = (new FormData(searchForm).get('q') || '').toString().trim();
      location.href = 'shop.html' + (q ? '?q=' + encodeURIComponent(q) : '');
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      drawer && drawer.classList.remove('open');
      search && search.classList.remove('open');
    }
  });

  updateCartBadges();
  initReveal();
}

/* ---------- reveal ---------- */
function initReveal() {
  const els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { els.forEach(e => e.classList.add('on')); return; }
  const ro = new IntersectionObserver(entries => {
    entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('on'); ro.unobserve(en.target); } });
  }, { threshold: 0, rootMargin: '0px 0px -40px 0px' });
  els.forEach(e => ro.observe(e));
  setTimeout(() => els.forEach(e => { if (!e.classList.contains('on')) e.classList.add('on'); }), 2400);
}

document.addEventListener('DOMContentLoaded', () => { initChrome(); initQuickAdd(); });
