/* Bosque encantado: imagem de fundo cobrindo o site todo, névoa,
   vaga-lumes amarelos voando pela página e passarinhos azuis. */
(() => {
  "use strict";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);

  const root = document.createElement("div");
  root.className = "forest";
  root.setAttribute("aria-hidden", "true");
  root.innerHTML = `
    <div class="f-img"></div>
    <div class="f-glow"></div>
    <div class="f-fog f-fog-1"></div><div class="f-fog f-fog-2"></div>
    <div class="f-vignette"></div>`;
  document.body.prepend(root);
  const fx = document.createElement("canvas");
  fx.className = "f-fx"; fx.setAttribute("aria-hidden", "true");
  document.body.appendChild(fx);
  const birds = document.createElement("div");
  birds.className = "f-birds"; birds.setAttribute("aria-hidden", "true");
  document.body.appendChild(birds);

  const img = root.querySelector(".f-img");
  addEventListener("scroll", () => { img.style.transform = `translate3d(0,${-Math.min(140, scrollY * .05)}px,0)`; }, { passive: true });

  /* ---------- vaga-lumes ---------- */
  let W = 0, H = 0, ctx, parts = [], sprite;
  function makeSprite() {
    sprite = document.createElement("canvas"); sprite.width = sprite.height = 96;
    const s = sprite.getContext("2d"), g = s.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, "rgba(255,255,230,1)");
    g.addColorStop(.08, "rgba(255,240,150,1)");
    g.addColorStop(.22, "rgba(255,206,70,.6)");
    g.addColorStop(.5, "rgba(255,180,40,.16)");
    g.addColorStop(1, "rgba(255,170,30,0)");
    s.fillStyle = g; s.fillRect(0, 0, 96, 96);
  }
  function seed() {
    const n = Math.round(Math.min(70, Math.max(30, W * H / 18000)));
    parts = [];
    for (let i = 0; i < n; i++) {
      const near = Math.random() < .12;                 // alguns bem perto, grandes e desfocados
      parts.push({
        x: Math.random() * W, y: Math.random() * H,
        a: Math.random() * Math.PI * 2, sp: near ? .25 + Math.random() * .3 : .35 + Math.random() * .7,
        turn: 0, ph: Math.random() * 6.3, pf: .5 + Math.random() * 1.4,
        s: near ? 50 + Math.random() * 40 : 12 + Math.random() * 22, near,
      });
    }
  }
  function resize() {
    W = innerWidth; H = innerHeight;
    fx.width = Math.round(W * DPR); fx.height = Math.round(H * DPR);
    fx.style.width = W + "px"; fx.style.height = H + "px";
    ctx = fx.getContext("2d"); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    seed();
  }
  let last = 0, running = true, lastScroll = scrollY;
  function frame(t) {
    if (!running) return;
    const dt = Math.min(50, t - last) / 16.7; last = t;
    const ds = scrollY - lastScroll; lastScroll = scrollY;     // acompanham levemente a rolagem
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    for (const p of parts) {
      p.turn += (Math.random() - .5) * .08; p.turn *= .96; p.a += p.turn * dt;
      p.x += Math.cos(p.a) * p.sp * dt; p.y += Math.sin(p.a) * p.sp * .7 * dt - ds * (p.near ? .25 : .08);
      if (p.x < -60) p.x = W + 60; else if (p.x > W + 60) p.x = -60;
      if (p.y < -60) p.y = H + 60; else if (p.y > H + 60) p.y = -60;
      const pulse = Math.pow((Math.sin(t / 1000 * p.pf + p.ph) + 1) / 2, 1.8);
      ctx.globalAlpha = p.near ? .18 + pulse * .25 : .25 + pulse * .75;
      ctx.drawImage(sprite, p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    ctx.globalAlpha = 1;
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
  const lerp = (a, b, t) => a + (b - a) * t;
  function spawnBird() {
    if (document.hidden || birdCount >= 2) return;
    const el = document.createElement("div");
    const far = Math.random() < .4, dir = Math.random() < .5 ? 1 : -1;
    const s = far ? 22 + Math.random() * 8 : 32 + Math.random() * 14;
    el.className = "f-bird" + (far ? " far" : "");
    el.style.width = s + "px";
    el.innerHTML = `<div style="transform:scaleX(${dir})">${BIRD}</div>`;
    birds.appendChild(el); birdCount++;
    const y0 = H * (.06 + Math.random() * .5), y1 = y0 + (Math.random() - .5) * H * .25, y2 = y0 + (Math.random() - .5) * H * .35;
    const x0 = dir > 0 ? -80 : W + 80, x2 = dir > 0 ? W + 80 : -80;
    const kf = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, y = t < .5 ? lerp(y0, y1, t * 2) : lerp(y1, y2, (t - .5) * 2);
      kf.push({ transform: `translate(${lerp(x0, x2, t)}px, ${y + Math.sin(t * Math.PI * 6) * 10}px)` });
    }
    el.animate(kf, { duration: (far ? 15000 : 9000) + Math.random() * 6000, easing: "linear" }).onfinish = () => { el.remove(); birdCount--; };
  }

  makeSprite(); resize();
  let rt, lastW = innerWidth;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (Math.abs(innerWidth - lastW) > 40 || innerHeight > H + 140) { lastW = innerWidth; resize(); } }, 200); });

  if (reduced) { last = performance.now(); frame(last); running = false; return; }
  requestAnimationFrame(t => { last = t; frame(t); });
  document.addEventListener("visibilitychange", () => { running = !document.hidden; if (running) requestAnimationFrame(t => { last = t; frame(t); }); });
  setTimeout(spawnBird, 1500);
  (function loop() { setTimeout(() => { spawnBird(); loop(); }, 5000 + Math.random() * 7000); })();
})();
