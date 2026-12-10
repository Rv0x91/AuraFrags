/* Aura Background Studio — processing worker (solid-colour engine) */

function srgbToLab(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  r = r > 0.04045 ? Math.pow((r + 0.055) / 1.055, 2.4) : r / 12.92;
  g = g > 0.04045 ? Math.pow((g + 0.055) / 1.055, 2.4) : g / 12.92;
  b = b > 0.04045 ? Math.pow((b + 0.055) / 1.055, 2.4) : b / 12.92;
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  let y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.0;
  let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = t => (t > 0.008856 ? Math.cbrt(t) : (7.787 * t + 16 / 116));
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function buildLab(pixels, count) {
  const L = new Float32Array(count);
  const A = new Float32Array(count);
  const B = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    const lab = srgbToLab(pixels[o], pixels[o + 1], pixels[o + 2]);
    L[i] = lab[0]; A[i] = lab[1]; B[i] = lab[2];
  }
  return { L, A, B };
}

function selectWand(pixels, width, height, seedX, seedY, tol) {
  const n = width * height;
  const { L, A, B } = buildLab(pixels, n);
  const mask = new Uint8Array(n);
  if (seedX < 0 || seedY < 0 || seedX >= width || seedY >= height) return mask;
  const si = seedY * width + seedX;
  if (pixels[si * 4 + 3] < 8) return mask;

  const sL = L[si], sA = A[si], sB = B[si];
  const maxD = (tol / 255) * 100;
  const maxD2 = maxD * maxD;

  const stack = new Int32Array(n);
  let head = 0, tail = 0;
  stack[tail++] = si;
  mask[si] = 1;

  while (head < tail) {
    const idx = stack[head++];
    const x = idx % width;
    const y = (idx / width) | 0;

    if (x > 0) {
      const ni = idx - 1;
      if (!mask[ni] && pixels[ni * 4 + 3] >= 8 &&
          (L[ni] - sL) ** 2 + (A[ni] - sA) ** 2 + (B[ni] - sB) ** 2 <= maxD2) {
        mask[ni] = 1; stack[tail++] = ni;
      }
    }
    if (x < width - 1) {
      const ni = idx + 1;
      if (!mask[ni] && pixels[ni * 4 + 3] >= 8 &&
          (L[ni] - sL) ** 2 + (A[ni] - sA) ** 2 + (B[ni] - sB) ** 2 <= maxD2) {
        mask[ni] = 1; stack[tail++] = ni;
      }
    }
    if (y > 0) {
      const ni = idx - width;
      if (!mask[ni] && pixels[ni * 4 + 3] >= 8 &&
          (L[ni] - sL) ** 2 + (A[ni] - sA) ** 2 + (B[ni] - sB) ** 2 <= maxD2) {
        mask[ni] = 1; stack[tail++] = ni;
      }
    }
    if (y < height - 1) {
      const ni = idx + width;
      if (!mask[ni] && pixels[ni * 4 + 3] >= 8 &&
          (L[ni] - sL) ** 2 + (A[ni] - sA) ** 2 + (B[ni] - sB) ** 2 <= maxD2) {
        mask[ni] = 1; stack[tail++] = ni;
      }
    }
  }
  return mask;
}

function selectGlobal(pixels, width, height, samples, tol) {
  const n = width * height;
  const { L, A, B } = buildLab(pixels, n);
  const mask = new Uint8Array(n);
  if (!samples || !samples.length) return mask;

  const maxD = (tol / 255) * 100;
  const maxD2 = maxD * maxD + 1e-6;
  const labs = samples.map(s => {
    const l = srgbToLab(s.r, s.g, s.b);
    return [Math.fround(l[0]), Math.fround(l[1]), Math.fround(l[2])];
  });

  for (let i = 0; i < n; i++) {
    if (pixels[i * 4 + 3] < 8) continue;
    for (let k = 0; k < labs.length; k++) {
      const dl = L[i] - labs[k][0];
      const da = A[i] - labs[k][1];
      const db = B[i] - labs[k][2];
      if (dl * dl + da * da + db * db <= maxD2) { mask[i] = 1; break; }
    }
  }
  return mask;
}

/* ---------- edge refinement (Phase 3 subset) ---------- */
function cleanMask(mask, w, h) {
  const n = w * h, out = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let c = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= w) continue;
          c += mask[yy * w + xx] ? 1 : 0;
        }
      }
      out[y * w + x] = c >= 5 ? 1 : 0;
    }
  }
  return out;
}

function morphMask(mask, w, h, r, dilate) {
  if (!r) return mask;
  const n = w * h, t1 = new Uint8Array(n), t2 = new Uint8Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - r), b = Math.min(w - 1, x + r);
      let v = dilate ? 0 : 1;
      for (let k = a; k <= b; k++) {
        const s = mask[y * w + k];
        if (dilate) { if (s) { v = 1; break; } } else if (!s) { v = 0; break; }
      }
      t1[y * w + x] = v;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = Math.max(0, y - r), b = Math.min(h - 1, y + r);
      let v = dilate ? 0 : 1;
      for (let k = a; k <= b; k++) {
        const s = t1[k * w + x];
        if (dilate) { if (s) { v = 1; break; } } else if (!s) { v = 0; break; }
      }
      t2[y * w + x] = v;
    }
  }
  return t2;
}

function boxBlur(src, w, h, r) {
  const win = 2 * r + 1, n = w * h;
  const tmp = new Float32Array(n), out = new Float32Array(n);
  const cx = x => (x < 0 ? 0 : x >= w ? w - 1 : x);
  const cy = y => (y < 0 ? 0 : y >= h ? h - 1 : y);
  for (let y = 0; y < h; y++) {
    const base = y * w;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[base + cx(k)];
    for (let x = 0; x < w; x++) {
      tmp[base + x] = sum / win;
      sum += src[base + cx(x + r + 1)] - src[base + cx(x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[cy(k) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / win;
      sum += tmp[cy(y + r + 1) * w + x] - tmp[cy(y - r) * w + x];
    }
  }
  return out;
}

function applyRemoval(pixels, mask, width, height, opts) {
  const w = width, h = height, n = w * h;
  opts = opts || {};
  let m = mask;
  const clean = Math.max(0, Math.min(5, opts.clean | 0));
  for (let k = 0; k < clean; k++) m = cleanMask(m, w, h);
  const ex = Math.max(-8, Math.min(8, opts.expand | 0));
  if (ex) m = morphMask(m, w, h, Math.abs(ex), ex > 0);

  const cover = new Float32Array(n);
  for (let i = 0; i < n; i++) cover[i] = m[i] ? 1 : 0;
  const smooth = Math.max(0, Math.min(24, opts.smooth | 0));
  const cov = smooth ? boxBlur(cover, w, h, smooth) : cover;

  const samples = (opts.samples || []).map(s => [s.r, s.g, s.b]);
  const out = new Uint8ClampedArray(pixels);
  const clamp = v => (v < 0 ? 0 : v > 255 ? 255 : v);

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const a0 = pixels[o + 3];
    // Removed pixels stay fully transparent (no background halo).
    if (m[i]) { out[o + 3] = 0; continue; }
    // Only soften the subject side of the boundary.
    const c = cov[i];
    if (c <= 0.002) continue;
    let r = pixels[o], g = pixels[o + 1], b = pixels[o + 2];
    if (opts.despill && samples.length) {
      let best = samples[0], bd = Infinity;
      for (let k = 0; k < samples.length; k++) {
        const s = samples[k];
        const d = (r - s[0]) ** 2 + (g - s[1]) ** 2 + (b - s[2]) ** 2;
        if (d < bd) { bd = d; best = s; }
      }
      const inv = Math.max(0.02, 1 - c);
      r = (pixels[o] - best[0] * c) / inv;
      g = (pixels[o + 1] - best[1] * c) / inv;
      b = (pixels[o + 2] - best[2] * c) / inv;
    }
    out[o] = clamp(r); out[o + 1] = clamp(g); out[o + 2] = clamp(b);
    out[o + 3] = Math.round(a0 * (1 - c));
  }
  return out;
}

self.onmessage = e => {
  const msg = e.data || {};
  const id = msg.id;
  try {
    let result, transfer = [];
    if (msg.type === 'selectWand') {
      result = { mask: selectWand(msg.pixels, msg.width, msg.height, msg.seedX, msg.seedY, msg.tol) };
      transfer = [result.mask.buffer];
    } else if (msg.type === 'selectGlobal') {
      result = { mask: selectGlobal(msg.pixels, msg.width, msg.height, msg.samples, msg.tol) };
      transfer = [result.mask.buffer];
    } else if (msg.type === 'applyRemoval') {
      result = { pixels: applyRemoval(msg.pixels, msg.mask, msg.width, msg.height, msg.opts) };
      transfer = [result.pixels.buffer];
    } else {
      throw new Error('Unknown task: ' + msg.type);
    }
    self.postMessage({ id, ok: true, ...result }, transfer);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
};
