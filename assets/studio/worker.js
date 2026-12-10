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

self.onmessage = e => {
  const msg = e.data || {};
  const id = msg.id;
  try {
    let result;
    if (msg.type === 'selectWand') {
      result = { mask: selectWand(msg.pixels, msg.width, msg.height, msg.seedX, msg.seedY, msg.tol) };
    } else if (msg.type === 'selectGlobal') {
      result = { mask: selectGlobal(msg.pixels, msg.width, msg.height, msg.samples, msg.tol) };
    } else {
      throw new Error('Unknown task: ' + msg.type);
    }
    self.postMessage({ id, ok: true, ...result }, [result.mask.buffer]);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
};
