/* Floresta encantada: cenário desenhado em camadas (profundidade, névoa, luz),
   vaga-lumes, poeira dourada e passarinhos azuis atravessando a tela. */
(() => {
  "use strict";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);

  const root = document.createElement("div");
  root.className = "forest";
  root.setAttribute("aria-hidden", "true");
  root.innerHTML = `
    <canvas class="f-back"></canvas>
    <canvas class="f-rays"></canvas>
    <div class="f-fog f-fog-1"></div><div class="f-fog f-fog-2"></div>
    <canvas class="f-fx"></canvas>
    <canvas class="f-front"></canvas>
    <div class="f-vignette"></div>`;
  document.body.prepend(root);
  const birds = document.createElement("div");
  birds.className = "f-birds";
  birds.setAttribute("aria-hidden", "true");
  document.body.appendChild(birds);

  const cBack = root.querySelector(".f-back"), cRays = root.querySelector(".f-rays"),
        cFx = root.querySelector(".f-fx"), cFront = root.querySelector(".f-front");

  /* ---------- utilidades ---------- */
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
  const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  const HAZE = [92, 132, 112], DEEP = [3, 10, 8], LIGHT = [255, 222, 160];
  let W = 0, H = 0, light = { x: 0, y: 0 };

  function size(c, w, h) { c.width = Math.round(w * DPR); c.height = Math.round(h * DPR); c.style.width = w + "px"; c.style.height = h + "px"; const x = c.getContext("2d"); x.setTransform(DPR, 0, 0, DPR, 0, 0); return x; }

  /* ---------- árvore ---------- */
  function tree(ctx, r, x, ground, top, w, color, leafy, nb) {
    const sway = (r() - .5) * w * 2.2;
    ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - w * 1.9, ground + 2);
    ctx.quadraticCurveTo(x - w * .62, ground - w * .5, x - w * .5, ground - w * 2.2);
    ctx.quadraticCurveTo(x - w * .46 + sway, (ground + top) / 2, x - w * .3 + sway * .4, top);
    ctx.lineTo(x + w * .3 + sway * .4, top);
    ctx.quadraticCurveTo(x + w * .46 + sway, (ground + top) / 2, x + w * .5, ground - w * 2.2);
    ctx.quadraticCurveTo(x + w * .62, ground - w * .5, x + w * 1.9, ground + 2);
    ctx.closePath(); ctx.fill();
    // galhos
    const n = nb ?? (2 + Math.floor(r() * 4));
    for (let i = 0; i < n; i++) {
      const t = .35 + r() * .55, y = lerp(ground, top, t), side = r() < .5 ? -1 : 1;
      const len = w * (3 + r() * 7), sx = x + sway * (t * 1.2) * .6;
      const ex = sx + side * len, ey = y - len * (.35 + r() * .6);
      ctx.lineWidth = Math.max(1, w * (.18 + r() * .14));
      ctx.beginPath(); ctx.moveTo(sx, y); ctx.quadraticCurveTo(sx + side * len * .5, y - len * .05, ex, ey); ctx.stroke();
      if (leafy) foliage(ctx, r, ex, ey, len * .32, color, 5);
    }
  }
  function foliage(ctx, r, cx, cy, rad, color, n) {
    ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = r() * rad;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * .6, rad * (.35 + r() * .45), 0, 7); ctx.fill();
    }
  }

  /* ---------- cenário de fundo ---------- */
  function drawBack() {
    const ctx = size(cBack, W, H + 120);
    const h = H + 120, r = rng(2025);
    // céu entre as copas
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#10291f"); g.addColorStop(.4, "#163626"); g.addColorStop(1, "#050d09");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
    glow(ctx, .95, Math.max(W, H) * .85);

    const layers = [.08, .26, .46, .66];
    layers.forEach((d, li) => {
      const sc = .22 + d * .7;                       // menos resolução = mais desfoque (profundidade)
      const off = document.createElement("canvas");
      off.width = Math.ceil(W * sc); off.height = Math.ceil(h * sc);
      const o = off.getContext("2d"); o.scale(sc, sc);
      const col = rgba(mix(HAZE, DEEP, .34 + d * .66));
      const ground = h * (.8 + d * .1), unit = Math.max(.55, Math.min(W / 1400, 1.2));
      // copa contínua no alto
      if (d < .5) for (let x = -60; x < W + 60; x += 34 + r() * 40) foliage(o, r, x, h * (.02 + r() * .1) - d * 40, (60 + r() * 60) * (1 - d * .3), col, 6);
      const count = Math.round(W / (52 + d * 120)) + 2;
      for (let i = 0; i < count; i++) {
        const x = (i + r() * .9) * (W / count) - 20;
        if (d > .5 && Math.abs(x - light.x) < W * .1) continue; // abre uma clareira na luz
        tree(o, r, x, ground + r() * 20, -20, (4 + d * 20 + r() * d * 14) * unit, col, d > .2 && d < .6);
      }
      // chão da camada
      o.fillStyle = col; o.beginPath(); o.moveTo(0, h);
      for (let x = 0; x <= W + 40; x += 40) o.lineTo(x, ground - 6 - Math.sin(x * .006 + li) * 14 * (1 + d));
      o.lineTo(W, h); o.closePath(); o.fill();
      ctx.drawImage(off, 0, 0, W, h);
      // neblina entre camadas (perspectiva atmosférica)
      const fog = ctx.createLinearGradient(0, h * .35, 0, h);
      fog.addColorStop(0, rgba(HAZE, 0)); fog.addColorStop(1, rgba(HAZE, .13 - d * .08));
      ctx.fillStyle = fog; ctx.fillRect(0, 0, W, h);
      if (li === 1 || li === 2) glow(ctx, li === 1 ? .45 : .22, Math.max(W, H) * .5);
    });
    // brilhos desfocados (bokeh) ao longe
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 26; i++) {
      const x = r() * W, y = r() * h * .7, rad = 4 + r() * 16;
      const b = ctx.createRadialGradient(x, y, 0, x, y, rad);
      b.addColorStop(0, rgba(LIGHT, .16 + r() * .14)); b.addColorStop(1, rgba(LIGHT, 0));
      ctx.fillStyle = b; ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }
  function glow(ctx, a, rad) {
    const g = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, rad);
    g.addColorStop(0, rgba(LIGHT, a)); g.addColorStop(.25, rgba([240, 200, 130], a * .45)); g.addColorStop(1, rgba(LIGHT, 0));
    ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H + 200); ctx.globalCompositeOperation = "source-over";
  }

  /* ---------- feixes de luz ---------- */
  function drawRays() {
    const ctx = size(cRays, W, H), r = rng(77);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 9; i++) {
      const ang = Math.PI / 2 + (r() - .5) * 1.05, len = H * (1.1 + r() * .4), wd = 30 + r() * 110;
      const ex = light.x + Math.cos(ang) * len, ey = light.y + Math.sin(ang) * len;
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      const g = ctx.createLinearGradient(light.x, light.y, ex, ey);
      g.addColorStop(0, rgba(LIGHT, .16 + r() * .1)); g.addColorStop(.6, rgba(LIGHT, .05)); g.addColorStop(1, rgba(LIGHT, 0));
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(light.x + nx * 6, light.y + ny * 6); ctx.lineTo(light.x - nx * 6, light.y - ny * 6);
      ctx.lineTo(ex - nx * wd, ey - ny * wd); ctx.lineTo(ex + nx * wd, ey + ny * wd); ctx.closePath(); ctx.fill();
    }
  }

  /* ---------- primeiro plano: troncos nas bordas, folhas pendentes, samambaias ---------- */
  function drawFront() {
    const ctx = size(cFront, W, H), r = rng(9);
    const dark = "#030a07", mobile = W < 700;
    const tw = Math.max(mobile ? 22 : 40, W * .045);
    [[-tw * .35, 1], [W + tw * .35, -1]].forEach(([x, side]) => {
      tree(ctx, r, x, H + 10, -40, tw, dark, false, 0);
      // contraluz na borda que olha para a clareira
      ctx.save(); ctx.globalCompositeOperation = "source-atop";
      const g = ctx.createLinearGradient(x, 0, x + side * tw * .9, 0);
      g.addColorStop(.55, "rgba(255,210,140,0)"); g.addColorStop(1, "rgba(255,210,140,.16)");
      ctx.fillStyle = g; ctx.fillRect(Math.min(x, x + side * tw), 0, tw * 1.2, H); ctx.restore();
    });
    // galhos com folhas pendendo do alto
    const vines = mobile ? 5 : 9;
    for (let i = 0; i < vines; i++) {
      const left = i % 2 === 0, x = left ? r() * W * .28 : W - r() * W * .28, len = H * (.08 + r() * (mobile ? .14 : .24));
      ctx.strokeStyle = dark; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x, -5); ctx.quadraticCurveTo(x + (r() - .5) * 30, len / 2, x + (r() - .5) * 16, len); ctx.stroke();
      for (let y = 6; y < len; y += 7 + r() * 6) {
        const s = 4 + r() * 6, ang = (r() - .5) * 1.6;
        ctx.save(); ctx.translate(x + Math.sin(y * .05) * 4, y); ctx.rotate(ang + (r() < .5 ? .6 : -.6));
        ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(0, s, s * .45, s, 0, 0, 7); ctx.fill(); ctx.restore();
      }
    }
    // copa escura no topo das bordas
    foliage(ctx, r, 0, -10, mobile ? 70 : 130, dark, 16);
    foliage(ctx, r, W, -10, mobile ? 70 : 130, dark, 16);
    // samambaias nos cantos de baixo
    const fern = (bx, dir, scale) => {
      for (let f = 0; f < 6; f++) {
        const ang = -Math.PI / 2 + dir * (.25 + f * .2) + (r() - .5) * .2, L = (90 + r() * 90) * scale;
        ctx.save(); ctx.translate(bx + dir * f * 6, H + 6); ctx.rotate(ang + Math.PI / 2);
        ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-dir * L * .15, -L * .5, -dir * L * .05, -L); ctx.stroke();
        for (let k = 0; k < 14; k++) {
          const t = k / 14, y = -L * t, w = (1 - t) * L * .22 + 3;
          ctx.fillStyle = dark;
          ctx.beginPath(); ctx.ellipse(-dir * L * .15 * Math.sin(t * 3) - w * .5, y, w * .5, 3.2 * scale + 1, -.5, 0, 7); ctx.fill();
          ctx.beginPath(); ctx.ellipse(-dir * L * .15 * Math.sin(t * 3) + w * .5, y, w * .5, 3.2 * scale + 1, .5, 0, 7); ctx.fill();
        }
        ctx.restore();
      }
    };
    const fs = mobile ? .7 : 1.1;
    fern(-10, 1, fs); fern(W + 10, -1, fs);
  }

  /* ---------- vaga-lumes e poeira dourada ---------- */
  let parts = [], sprite;
  function makeSprite() {
    sprite = document.createElement("canvas"); sprite.width = sprite.height = 64;
    const s = sprite.getContext("2d"), g = s.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,250,215,1)"); g.addColorStop(.12, "rgba(255,236,160,.95)"); g.addColorStop(.35, "rgba(240,220,120,.35)"); g.addColorStop(1, "rgba(240,220,120,0)");
    s.fillStyle = g; s.fillRect(0, 0, 64, 64);
  }
  function seedParts() {
    const n = Math.round(Math.min(48, Math.max(18, W * H / 26000)));
    parts = [];
    for (let i = 0; i < n; i++) parts.push({ kind: "fly", x: Math.random() * W, y: H * (.25 + Math.random() * .75), vx: 0, vy: 0, ph: Math.random() * 6.3, sp: .6 + Math.random() * 1.2, s: 10 + Math.random() * 16 });
    for (let i = 0; i < 40; i++) parts.push({ kind: "dust", x: light.x + (Math.random() - .5) * W * .5, y: Math.random() * H, vx: 0, vy: .08 + Math.random() * .18, ph: Math.random() * 6.3, s: 1 + Math.random() * 1.6 });
  }
  let fxCtx, last = 0, running = true;
  function frame(t) {
    if (!running) return;
    const dt = Math.min(50, t - last) / 16.7; last = t;
    fxCtx.clearRect(0, 0, W, H);
    fxCtx.globalCompositeOperation = "lighter";
    for (const p of parts) {
      if (p.kind === "fly") {
        p.vx = (p.vx + (Math.random() - .5) * .06) * .985; p.vy = (p.vy + (Math.random() - .5) * .06) * .985;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < -20) p.x = W + 20; if (p.x > W + 20) p.x = -20; if (p.y < H * .15) p.vy += .02; if (p.y > H + 10) p.y = H * .3;
        const a = Math.pow((Math.sin(t / 1000 * p.sp + p.ph) + 1) / 2, 2.2);
        fxCtx.globalAlpha = .15 + a * .85; fxCtx.drawImage(sprite, p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
      } else {
        p.y += p.vy * dt; p.x += Math.sin(t / 2400 + p.ph) * .15 * dt;
        if (p.y > H) { p.y = -5; p.x = light.x + (Math.random() - .5) * W * .5; }
        const d = Math.max(0, 1 - Math.abs(p.x - light.x) / (W * .35));
        fxCtx.globalAlpha = .55 * d; fxCtx.fillStyle = "#fff1cc";
        fxCtx.beginPath(); fxCtx.arc(p.x, p.y, p.s, 0, 7); fxCtx.fill();
      }
    }
    fxCtx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }

  /* ---------- passarinhos azuis ---------- */
  const BIRD = `<svg viewBox="0 0 120 60"><defs>
    <linearGradient id="bb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cb8ff"/><stop offset="1" stop-color="#2452c4"/></linearGradient>
    <linearGradient id="bw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d8df2"/><stop offset="1" stop-color="#173c9c"/></linearGradient></defs>
    <path class="w2" d="M56 30 C52 16 62 6 78 4 C72 13 68 21 63 31 Z" fill="#163a8f"/>
    <path d="M24 34 L4 27 L9 34 L3 41 Z" fill="#1b3f96"/>
    <path d="M20 34 C30 26 48 24 62 26 C70 20 82 18 90 24 C96 28 96 34 90 37 C80 42 62 44 46 42 C36 41 26 39 20 34 Z" fill="url(#bb)"/>
    <path d="M48 40 C60 44 74 43 87 37 C80 44 66 47 54 45 C50 44 48 42 48 40 Z" fill="#f4f1ea"/>
    <circle cx="86" cy="28" r="2.3" fill="#0b0b0b"/><circle cx="86.7" cy="27.3" r=".7" fill="#fff"/>
    <path d="M94 29.5 L103 31.5 L94 33.5 Z" fill="#e7a33b"/>
    <path class="w1" d="M56 30 C48 12 62 -2 84 -2 C76 10 70 20 64 32 Z" fill="url(#bw)"/></svg>`;
  let birdCount = 0;
  function spawnBird() {
    if (document.hidden || birdCount >= 3) return;
    const el = document.createElement("div");
    const far = Math.random() < .4, dir = Math.random() < .5 ? 1 : -1;
    const s = far ? 22 + Math.random() * 8 : 32 + Math.random() * 16;
    el.className = "f-bird" + (far ? " far" : "");
    el.style.width = s + "px";
    el.innerHTML = `<div style="transform:scaleX(${dir})">${BIRD}</div>`;
    birds.appendChild(el); birdCount++;
    const y0 = H * (.06 + Math.random() * .5), y1 = y0 + (Math.random() - .5) * H * .25, y2 = y0 + (Math.random() - .5) * H * .35;
    const x0 = dir > 0 ? -80 : W + 80, x2 = dir > 0 ? W + 80 : -80;
    const dur = (far ? 15000 : 9000) + Math.random() * 6000;
    const kf = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, y = t < .5 ? lerp(y0, y1, t * 2) : lerp(y1, y2, (t - .5) * 2);
      kf.push({ transform: `translate(${lerp(x0, x2, t)}px, ${y + Math.sin(t * Math.PI * 6) * 10}px)` });
    }
    el.animate(kf, { duration: dur, easing: "linear" }).onfinish = () => { el.remove(); birdCount--; };
  }

  /* ---------- montar ---------- */
  function build() {
    W = innerWidth; H = innerHeight;
    light = { x: W * (W < 700 ? .5 : .62), y: -H * .08 };
    drawBack(); drawRays(); drawFront();
    fxCtx = size(cFx, W, H); seedParts();
  }
  makeSprite(); build();
  let rt, lastW = innerWidth;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (Math.abs(innerWidth - lastW) > 40 || innerHeight > H + 140) { lastW = innerWidth; build(); } }, 200); });
  addEventListener("scroll", () => { cBack.style.transform = `translateY(${-Math.min(120, scrollY * .06)}px)`; }, { passive: true });

  if (reduced) { frame(performance.now()); running = false; return; }
  requestAnimationFrame(t => { last = t; frame(t); });
  document.addEventListener("visibilitychange", () => { running = !document.hidden; if (running) requestAnimationFrame(t => { last = t; frame(t); }); });
  setTimeout(spawnBird, 1200);
  (function loop() { setTimeout(() => { spawnBird(); loop(); }, 3500 + Math.random() * 5000); })();
})();
