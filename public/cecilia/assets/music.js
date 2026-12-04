/* Música de fundo: valsa original de caixinha de música (assets/musica.mp3, composta para o site).
   Os navegadores só deixam tocar som depois de um toque, então ela começa no primeiro toque na
   página, baixinha. O botão dourado liga/desliga, e a escolha fica lembrada neste aparelho. */
(() => {
  "use strict";
  const KEY = "cecilia-musica", POS = "cecilia-musica-pos", VOL = 0.28;
  const get = (s, k) => { try { return s.getItem(k); } catch { return null; } };
  const set = (s, k, v) => { try { s.setItem(k, v); } catch {} };
  const audio = new Audio("assets/musica.mp3");
  audio.loop = true; audio.preload = "none"; audio.volume = 0;
  let on = get(localStorage, KEY) !== "off", playing = false, fadeT;

  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "music-btn";
  btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg><i class="bars"><b></b><b></b><b></b></i>`;
  document.body.appendChild(btn);
  const ui = () => { btn.classList.toggle("on", playing); btn.setAttribute("aria-pressed", playing); btn.setAttribute("aria-label", playing ? "Desligar música" : "Ligar música"); };
  ui();

  function fade(to, ms, done) {
    clearInterval(fadeT); const from = audio.volume, t0 = performance.now();
    fadeT = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); audio.volume = from + (to - from) * k; if (k >= 1) { clearInterval(fadeT); done && done(); } }, 40);
  }
  async function play() {
    if (playing) return;
    const p = parseFloat(get(sessionStorage, POS)); if (p > 0 && !audio.currentTime) { try { audio.currentTime = p; } catch {} }
    try { await audio.play(); playing = true; ui(); fade(VOL, 2500); } catch { playing = false; ui(); }
  }
  function pause() { if (!playing) return; playing = false; ui(); fade(0, 500, () => audio.pause()); }

  btn.addEventListener("click", e => {
    e.stopPropagation();
    if (playing) { on = false; set(localStorage, KEY, "off"); pause(); } else { on = true; set(localStorage, KEY, "on"); play(); }
  });
  const first = e => {
    if (e.target.closest && e.target.closest(".music-btn")) return;
    ["pointerdown", "keydown"].forEach(t => removeEventListener(t, first, true));
    if (on) play();
  };
  ["pointerdown", "keydown"].forEach(t => addEventListener(t, first, true));
  // continua do mesmo ponto ao trocar de página
  addEventListener("pagehide", () => set(sessionStorage, POS, String(audio.currentTime || 0)));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (playing) { audio.pause(); btn.dataset.resume = 1; } }
    else if (btn.dataset.resume) { delete btn.dataset.resume; audio.play().catch(() => { playing = false; ui(); }); }
  });
})();
