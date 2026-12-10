/* Aura Background Studio — editor (Phases 1–2: image, colour engine) */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var el = {
    btnOpen: $('btnOpen'), btnOpen2: $('btnOpen2'), file: $('file'), drop: $('drop'),
    imgMeta: $('imgMeta'), modeSeg: $('modeSeg'), modeHint: $('modeHint'), btnAI: $('btnAI'),
    curSwatch: $('curSwatch'), curHex: $('curHex'), curRgb: $('curRgb'),
    chips: $('chips'), btnClearSamples: $('btnClearSamples'),
    tol: $('tol'), tolVal: $('tolVal'),
    selSeg: $('selSeg'), btnInvert: $('btnInvert'), btnClearSel: $('btnClearSel'),
    btnApply: $('btnApply'), selCount: $('selCount'),
    smooth: $('smooth'), smoothVal: $('smoothVal'), expand: $('expand'), expandVal: $('expandVal'),
    clean: $('clean'), despill: $('despill'),
    btnExport: $('btnExport'), btnExport2: $('btnExport2'),
    btnUndo: $('btnUndo'), btnRedo: $('btnRedo'), btnReset: $('btnReset'),
    btnZoomOut: $('btnZoomOut'), btnZoomIn: $('btnZoomIn'), btnFit: $('btnFit'), btnActual: $('btnActual'),
    zoomVal: $('zoomVal'), dims: $('dims'), status: $('status'),
    stage: $('stage'), board: $('board'), canvas: $('canvas'), empty: $('empty'), busy: $('busy'),
    btnCompare: $('btnCompare'), toast: $('toast')
  };

  var ctx = el.canvas.getContext('2d');
  var workCanvas = null, origCanvas = null, maskCanvas = null, maskCtx = null;
  var worker = null, reqId = 0, pending = new Map();

  var S = {
    work: null, orig: null, mask: null,
    samples: [], cur: null,
    mode: 'wand', sel: 'replace',
    last: null, tol: 32,
    scale: 1, tx: 0, ty: 0, fitScale: 1,
    history: [], future: [],
    busy: false, showOriginal: false,
    fileName: 'design'
  };

  /* ---------- worker ---------- */
  try {
    worker = new Worker('assets/studio/worker.js');
    worker.onmessage = function (e) {
      var msg = e.data || {};
      var p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.ok) p.resolve(msg); else p.reject(new Error(msg.error || 'Worker error'));
    };
    worker.onerror = function () { toast('Processing worker failed — open this page from the dashboard server.'); };
  } catch (err) {
    toast('Web Workers unavailable — open this page from the dashboard server.');
  }

  function workerTask(type, payload, transfer) {
    return new Promise(function (resolve, reject) {
      if (!worker) { reject(new Error('Worker not available')); return; }
      var id = ++reqId;
      pending.set(id, { resolve: resolve, reject: reject });
      payload.id = id; payload.type = type;
      worker.postMessage(payload, transfer || []);
    });
  }

  /* ---------- helpers ---------- */
  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function setStatus(t, live) { el.status.textContent = t; el.status.classList.toggle('live', !!live); }
  function setBusy(b) { S.busy = b; el.busy.classList.toggle('on', b); }
  var toastTimer;
  function toast(m) {
    el.toast.textContent = m; el.toast.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.toast.classList.remove('on'); }, 2800);
  }

  /* ---------- image load ---------- */
  function loadFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) { toast('Please choose a PNG, JPG or WEBP image'); return; }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      var w = img.naturalWidth, h = img.naturalHeight, px = w * h;
      if (!w || !h) { toast('Invalid image'); return; }
      if (px > 40e6) { toast('Image too large — max ~40 MP'); return; }
      var c = makeCanvas(w, h), cx = c.getContext('2d');
      cx.drawImage(img, 0, 0);
      var data;
      try { data = cx.getImageData(0, 0, w, h); } catch (err) { toast('Could not read image pixels'); return; }

      S.fileName = (file.name || 'design').replace(/\.[^.]+$/, '') || 'design';
      S.orig = new ImageData(new Uint8ClampedArray(data.data), w, h);
      S.work = new ImageData(new Uint8ClampedArray(data.data), w, h);
      S.mask = null; S.samples = []; S.cur = null; S.last = null;
      S.history = []; S.future = []; S.showOriginal = false;

      origCanvas = makeCanvas(w, h); origCanvas.getContext('2d').putImageData(S.orig, 0, 0);
      workCanvas = makeCanvas(w, h); workCanvas.getContext('2d').putImageData(S.work, 0, 0);
      maskCanvas = makeCanvas(w, h); maskCtx = maskCanvas.getContext('2d');

      el.imgMeta.textContent = w + ' × ' + h + ' px · ' + (px / 1e6).toFixed(1) + ' MP';
      el.dims.textContent = w + ' × ' + h + ' px';
      el.empty.style.display = 'none';
      renderChips(); updateColorUI(); updateMaskCanvas(); updateSelCount();
      enableImageControls(true); updateHistoryButtons();

      requestAnimationFrame(fit);
      setStatus('Ready', true);
      if (px > 12e6) toast('Large image (' + (px / 1e6).toFixed(0) + ' MP) — processing may take a moment');
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('Could not load image'); };
    img.src = url;
  }

  function enableImageControls(on) {
    ['btnReset', 'btnFit', 'btnActual', 'btnExport', 'btnExport2', 'btnCompare'].forEach(function (id) { el[id].disabled = !on; });
    el.btnClearSel.disabled = !on; el.btnInvert.disabled = !on; el.btnApply.disabled = !on;
  }
  function updateHistoryButtons() {
    el.btnUndo.disabled = !S.history.length;
    el.btnRedo.disabled = !S.future.length;
  }

  /* ---------- rendering ---------- */
  function fit() {
    if (!S.work) return;
    var W = el.stage.clientWidth, H = el.stage.clientHeight;
    var s = Math.min(W / S.work.width, H / S.work.height) * 0.9;
    S.fitScale = s;
    S.scale = s;
    S.tx = (W - S.work.width * s) / 2;
    S.ty = (H - S.work.height * s) / 2;
    render();
  }
  function actual() {
    if (!S.work) return;
    var W = el.stage.clientWidth, H = el.stage.clientHeight;
    S.scale = 1;
    S.tx = (W - S.work.width) / 2;
    S.ty = (H - S.work.height) / 2;
    render();
  }
  function zoomBy(factor, cx, cy) {
    if (!S.work) return;
    var W = el.stage.clientWidth, H = el.stage.clientHeight;
    if (cx == null) cx = W / 2;
    if (cy == null) cy = H / 2;
    var min = Math.max(0.02, S.fitScale * 0.15), max = 40;
    var ns = Math.min(max, Math.max(min, S.scale * factor));
    var k = ns / S.scale;
    S.tx = cx - (cx - S.tx) * k;
    S.ty = cy - (cy - S.ty) * k;
    S.scale = ns;
    render();
  }

  function render() {
    var dpr = window.devicePixelRatio || 1;
    var W = el.stage.clientWidth, H = el.stage.clientHeight;
    if (el.canvas.width !== Math.round(W * dpr) || el.canvas.height !== Math.round(H * dpr)) {
      el.canvas.width = Math.round(W * dpr); el.canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);

    if (!S.work) { el.board.style.display = 'none'; el.zoomVal.textContent = '—'; return; }

    var w = S.work.width * S.scale, h = S.work.height * S.scale;
    el.board.style.display = 'block';
    el.board.style.left = S.tx + 'px';
    el.board.style.top = S.ty + 'px';
    el.board.style.width = w + 'px';
    el.board.style.height = h + 'px';

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = S.scale < 1;
    ctx.drawImage(S.showOriginal ? origCanvas : workCanvas, S.tx, S.ty, w, h);

    if (S.mask && !S.showOriginal && maskCanvas) {
      ctx.globalAlpha = 0.55;
      ctx.drawImage(maskCanvas, S.tx, S.ty, w, h);
      ctx.globalAlpha = 1;
    }
    el.zoomVal.textContent = Math.round(S.scale * 100) + '%';
  }

  function updateMaskCanvas() {
    if (!maskCanvas || !S.work) return;
    var w = S.work.width, h = S.work.height;
    if (!S.mask) { maskCtx.clearRect(0, 0, w, h); return; }
    var img = maskCtx.createImageData(w, h), d = img.data, m = S.mask;
    for (var i = 0; i < m.length; i++) {
      if (m[i]) { var o = i * 4; d[o] = 185; d[o + 1] = 243; d[o + 2] = 107; d[o + 3] = 140; }
    }
    maskCtx.putImageData(img, 0, 0);
  }

  function countMask() {
    if (!S.mask) return 0;
    var n = 0; for (var i = 0; i < S.mask.length; i++) if (S.mask[i]) n++;
    return n;
  }
  function updateSelCount() {
    var n = countMask();
    el.selCount.textContent = fmt(n);
    el.btnApply.disabled = !n;
    el.btnInvert.disabled = !S.mask;
    el.btnClearSel.disabled = !S.mask;
  }

  /* ---------- colour + selection ---------- */
  function rgbHex(r, g, b) {
    return '#' + [r, g, b].map(function (x) { return x.toString(16).padStart(2, '0'); }).join('').toUpperCase();
  }
  function updateColorUI() {
    if (!S.cur) { el.curSwatch.style.background = ''; el.curHex.textContent = '—'; el.curRgb.textContent = 'Click the image to sample'; return; }
    el.curSwatch.style.background = S.cur.hex;
    el.curHex.textContent = S.cur.hex;
    el.curRgb.textContent = 'rgb(' + S.cur.r + ', ' + S.cur.g + ', ' + S.cur.b + ')';
  }
  function addSample(c) {
    for (var i = 0; i < S.samples.length; i++) if (S.samples[i].hex === c.hex) return;
    S.samples.push(c);
    while (S.samples.length > 8) S.samples.shift();
    renderChips();
  }
  function renderChips() {
    el.chips.innerHTML = '';
    S.samples.forEach(function (s, idx) {
      var chip = document.createElement('span'); chip.className = 'chip-c';
      var dot = document.createElement('span'); dot.className = 'dotc'; dot.style.background = s.hex;
      var label = document.createElement('span'); label.textContent = s.hex;
      var x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.title = 'Remove';
      x.addEventListener('click', function () {
        S.samples.splice(idx, 1); renderChips();
        if (S.mode === 'global') {
          if (S.samples.length) runSelection();
          else { S.mask = null; updateMaskCanvas(); updateSelCount(); render(); }
        }
      });
      chip.appendChild(dot); chip.appendChild(label); chip.appendChild(x);
      el.chips.appendChild(chip);
    });
    el.btnClearSamples.disabled = !S.samples.length;
  }

  function sampleAt(ix, iy) {
    if (!S.work) return null;
    if (ix < 0 || iy < 0 || ix >= S.work.width || iy >= S.work.height) return null;
    var o = (iy * S.work.width + ix) * 4, d = S.work.data;
    if (d[o + 3] < 8) return null;
    var r = d[o], g = d[o + 1], b = d[o + 2];
    S.cur = { r: r, g: g, b: b, hex: rgbHex(r, g, b) };
    updateColorUI();
    addSample({ r: r, g: g, b: b, hex: S.cur.hex });
    return { x: ix, y: iy, r: r, g: g, b: b };
  }

  function combineMask(next) {
    if (S.sel !== 'add' && S.sel !== 'subtract') { S.mask = next; return; }
    if (!S.mask) { S.mask = (S.sel === 'subtract') ? new Uint8Array(next.length) : next; return; }
    var m = S.mask;
    if (S.sel === 'add') { for (var i = 0; i < m.length; i++) if (next[i]) m[i] = 1; }
    else { for (var j = 0; j < m.length; j++) if (next[j]) m[j] = 0; }
  }

  function runSelection() {
    if (!S.work || S.busy) return;
    if (S.mode === 'wand' && (!S.last || !S.last.seed)) return;
    if (S.mode === 'global' && !S.samples.length) { toast('Click the image to sample a background colour'); return; }

    var w = S.work.width, h = S.work.height;
    var pixels = S.work.data.slice();
    var tol = +el.tol.value;
    S.tol = tol;
    setBusy(true); setStatus('Processing…', false);

    var task;
    if (S.mode === 'wand') {
      task = workerTask('selectWand', { width: w, height: h, pixels: pixels, seedX: S.last.seed.x, seedY: S.last.seed.y, tol: tol }, [pixels.buffer]);
    } else {
      task = workerTask('selectGlobal', { width: w, height: h, pixels: pixels, samples: S.samples.map(function (s) { return { r: s.r, g: s.g, b: s.b }; }), tol: tol }, [pixels.buffer]);
    }
    task.then(function (out) {
      combineMask(out.mask);
      updateMaskCanvas(); updateSelCount(); render();
      setStatus(fmt(countMask()) + ' px selected', true);
    }).catch(function (err) {
      toast('Selection failed: ' + err.message);
      setStatus('Ready', false);
    }).finally(function () { setBusy(false); });
  }

  function reRunSelection() {
    if (!S.work) return;
    if (S.mode === 'wand' && S.last && S.last.seed) runSelection();
    else if (S.mode === 'global' && S.samples.length) runSelection();
  }

  /* ---------- apply / history ---------- */
  function snapshot() { return new ImageData(new Uint8ClampedArray(S.work.data), S.work.width, S.work.height); }
  function pushHistory() {
    if (!S.work) return;
    S.history.push(snapshot());
    if (S.history.length > 10) S.history.shift();
    S.future.length = 0;
    updateHistoryButtons();
  }
  function syncWork() {
    workCanvas.getContext('2d').putImageData(S.work, 0, 0);
    S.mask = null; updateMaskCanvas(); updateSelCount(); render();
  }
  function undo() {
    if (!S.history.length) return;
    S.future.push(snapshot());
    S.work = S.history.pop();
    syncWork(); updateHistoryButtons(); setStatus('Undo', true);
  }
  function redo() {
    if (!S.future.length) return;
    S.history.push(snapshot());
    S.work = S.future.pop();
    syncWork(); updateHistoryButtons(); setStatus('Redo', true);
  }
  function applyRemoval() {
    if (!S.work || !S.mask || S.busy) return;
    var n = countMask();
    if (!n) { toast('Nothing selected'); return; }
    var w = S.work.width, h = S.work.height;
    var pixels = S.work.data.slice();
    var mask = S.mask.slice();
    var opts = {
      smooth: +el.smooth.value,
      expand: +el.expand.value,
      clean: el.clean.checked ? 1 : 0,
      despill: el.despill.checked,
      samples: S.samples.map(function (s) { return { r: s.r, g: s.g, b: s.b }; })
    };
    pushHistory();
    setBusy(true); setStatus('Smoothing edges…', false);
    workerTask('applyRemoval', { width: w, height: h, pixels: pixels, mask: mask, opts: opts }, [pixels.buffer, mask.buffer])
      .then(function (out) {
        S.work = new ImageData(out.pixels, w, h);
        workCanvas.getContext('2d').putImageData(S.work, 0, 0);
        S.mask = null;
        updateMaskCanvas(); updateSelCount(); render();
        setStatus('Removed ' + fmt(n) + ' px · smoothed', true);
      })
      .catch(function (err) {
        toast('Removal failed: ' + err.message);
        setStatus('Ready', false);
      })
      .finally(function () { setBusy(false); });
  }
  function invertSelection() {
    if (!S.mask) { toast('Make a selection first'); return; }
    for (var i = 0; i < S.mask.length; i++) S.mask[i] = S.mask[i] ? 0 : 1;
    updateMaskCanvas(); updateSelCount(); render();
  }
  function clearSelection() {
    S.mask = null; updateMaskCanvas(); updateSelCount(); render();
  }
  function resetImage() {
    if (!S.orig) return;
    pushHistory();
    S.work = new ImageData(new Uint8ClampedArray(S.orig.data), S.orig.width, S.orig.height);
    syncWork(); setStatus('Reset to original', true);
  }

  /* ---------- export ---------- */
  function exportPNG() {
    if (!S.work) return;
    var c = makeCanvas(S.work.width, S.work.height);
    c.getContext('2d').putImageData(S.work, 0, 0);
    c.toBlob(function (blob) {
      if (!blob) { toast('Export failed'); return; }
      var a = document.createElement('a');
      var url = URL.createObjectURL(blob);
      a.href = url; a.download = S.fileName + '-transparent.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('Transparent PNG exported');
    }, 'image/png');
  }

  /* ---------- pointer interaction ---------- */
  var spaceDown = false, panning = false, moved = false;
  var startX = 0, startY = 0, startTx = 0, startTy = 0, downX = 0, downY = 0;

  function canvasPoint(e) {
    var r = el.canvas.getBoundingClientRect();
    return { mx: e.clientX - r.left, my: e.clientY - r.top };
  }
  function imagePoint(mx, my) {
    return { x: Math.floor((mx - S.tx) / S.scale), y: Math.floor((my - S.ty) / S.scale) };
  }

  el.canvas.addEventListener('pointerdown', function (e) {
    if (!S.work) return;
    var p = canvasPoint(e);
    if (spaceDown || e.button === 1) {
      panning = true; moved = false;
      startX = e.clientX; startY = e.clientY; startTx = S.tx; startTy = S.ty;
      el.stage.classList.add('panning', 'dragging');
      try { el.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault();
    } else if (e.button === 0) {
      downX = p.mx; downY = p.my; moved = false;
    }
  });

  el.canvas.addEventListener('pointermove', function (e) {
    if (!S.work) return;
    if (panning) {
      var dx = e.clientX - startX, dy = e.clientY - startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      S.tx = startTx + dx; S.ty = startTy + dy;
      render();
      return;
    }
    if (e.buttons & 1) {
      var p = canvasPoint(e);
      if (Math.abs(p.mx - downX) + Math.abs(p.my - downY) > 5) moved = true;
    }
  });

  function endPointer(e) {
    if (panning) {
      panning = false;
      el.stage.classList.remove('dragging');
      try { el.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      return;
    }
    if (e.button === 0 || e.type === 'pointerup') {
      if (!moved && S.work) handleClick(e);
    }
  }
  el.canvas.addEventListener('pointerup', endPointer);
  el.canvas.addEventListener('pointercancel', function (e) {
    panning = false; el.stage.classList.remove('dragging');
  });

  function handleClick(e) {
    var p = canvasPoint(e);
    var ip = imagePoint(p.mx, p.my);
    if (ip.x < 0 || ip.y < 0 || ip.x >= S.work.width || ip.y >= S.work.height) return;
    var c = sampleAt(ip.x, ip.y);
    if (!c) return;
    if (S.mode === 'wand') {
      S.last = { seed: { x: c.x, y: c.y } };
      runSelection();
    } else {
      S.last = { global: true };
      runSelection();
    }
  }

  el.canvas.addEventListener('wheel', function (e) {
    if (!S.work) return;
    e.preventDefault();
    var p = canvasPoint(e);
    zoomBy(e.deltaY < 0 ? 1.15 : 0.87, p.mx, p.my);
  }, { passive: false });

  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space' && !/input|textarea|select/i.test((e.target.tagName || ''))) {
      spaceDown = true; el.stage.classList.add('panning'); e.preventDefault();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault(); if (e.shiftKey) redo(); else undo();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
    if (e.key === 'Escape') clearSelection();
  });
  window.addEventListener('keyup', function (e) {
    if (e.code === 'Space') { spaceDown = false; el.stage.classList.remove('panning'); }
  });

  /* ---------- UI wiring ---------- */
  function openPicker() { el.file.click(); }
  el.btnOpen.addEventListener('click', openPicker);
  el.btnOpen2.addEventListener('click', openPicker);
  el.drop.addEventListener('click', openPicker);
  el.file.addEventListener('change', function () { if (el.file.files[0]) loadFile(el.file.files[0]); el.file.value = ''; });

  ['dragenter', 'dragover'].forEach(function (ev) {
    el.drop.addEventListener(ev, function (e) { e.preventDefault(); el.drop.classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    el.drop.addEventListener(ev, function (e) { e.preventDefault(); el.drop.classList.remove('over'); });
  });
  el.drop.addEventListener('drop', function (e) {
    if (e.dataTransfer.files && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
  });
  el.stage.addEventListener('dragover', function (e) { e.preventDefault(); });
  el.stage.addEventListener('drop', function (e) {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]);
  });

  el.modeSeg.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    S.mode = b.getAttribute('data-mode');
    Array.prototype.forEach.call(el.modeSeg.children, function (x) { x.classList.toggle('on', x === b); });
    el.modeHint.textContent = S.mode === 'wand'
      ? 'Click a background pixel to select the connected area.'
      : 'Sample one or more colours; everything within tolerance is selected.';
    reRunSelection();
  });

  el.selSeg.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    S.sel = b.getAttribute('data-sel');
    Array.prototype.forEach.call(el.selSeg.children, function (x) { x.classList.toggle('on', x === b); });
  });

  var tolTimer;
  el.tol.addEventListener('input', function () {
    el.tolVal.textContent = el.tol.value;
    clearTimeout(tolTimer);
    tolTimer = setTimeout(reRunSelection, 160);
  });

  el.smooth.addEventListener('input', function () { el.smoothVal.textContent = el.smooth.value; });
  el.expand.addEventListener('input', function () { el.expandVal.textContent = el.expand.value; });

  el.btnClearSamples.addEventListener('click', function () {
    S.samples = []; renderChips(); S.cur = null; updateColorUI();
    if (S.mode === 'global') { S.mask = null; updateMaskCanvas(); updateSelCount(); render(); }
  });

  el.btnInvert.addEventListener('click', invertSelection);
  el.btnClearSel.addEventListener('click', clearSelection);
  el.btnApply.addEventListener('click', applyRemoval);
  el.btnExport.addEventListener('click', exportPNG);
  el.btnExport2.addEventListener('click', exportPNG);
  el.btnUndo.addEventListener('click', undo);
  el.btnRedo.addEventListener('click', redo);
  el.btnReset.addEventListener('click', resetImage);

  el.btnZoomIn.addEventListener('click', function () { zoomBy(1.2); });
  el.btnZoomOut.addEventListener('click', function () { zoomBy(1 / 1.2); });
  el.btnFit.addEventListener('click', fit);
  el.btnActual.addEventListener('click', actual);

  function compareOn() { if (!S.work) return; S.showOriginal = true; render(); }
  function compareOff() { if (!S.showOriginal) return; S.showOriginal = false; render(); }
  el.btnCompare.addEventListener('pointerdown', compareOn);
  el.btnCompare.addEventListener('pointerup', compareOff);
  el.btnCompare.addEventListener('pointerleave', compareOff);
  el.btnCompare.addEventListener('pointercancel', compareOff);

  if (window.ResizeObserver) new ResizeObserver(function () { render(); }).observe(el.stage);
  window.addEventListener('resize', render);

  /* initial */
  enableImageControls(false);
  el.btnInvert.disabled = true; el.btnClearSel.disabled = true; el.btnApply.disabled = true;
  el.tolVal.textContent = el.tol.value;
  renderChips(); updateColorUI();
  render();
})();
