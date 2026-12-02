/* Variantes de la pantalla "ranking" (Top del día).
 * Solo fuentes de marca (Tondu, Neo Sans), solo teal / onda / gris Noraver / blanco.
 * Superficies claras con var(--superficie) / var(--superficie-texto) y detalles con var(--acento),
 * para comparar Blanco / Gris / Verde claro con el selector «Tarjeta clara».
 * Sistema: márgenes 96px, ritmo de 8px, título 104px, eyebrow 32px, texto 38–44px; el botón lo define index.html.
 * Cada variante limpia sus temporizadores en onHide(). */
(function () {
  const DATA = [
    { n: "Valentina", s: 196, lv: "¡Legendario!", d: "Difícil", k: 3 },
    { n: "Juan Diego", s: 194, lv: "¡Megagrito!", d: "Difícil", k: 3, me: true },
    { n: "Andrés", s: 188, lv: "¡Megagrito!", d: "Difícil", k: 3 },
    { n: "Sofía", s: 160, lv: "Grito fuerte", d: "Difícil", k: 3 },
    { n: "Camila", s: 142, lv: "¡Megagrito!", d: "Intermedio", k: 2 },
    { n: "Isabella", s: 110, lv: "Grito", d: "Intermedio", k: 2 },
    { n: "Mateo", s: 92, lv: "¡Grito!", d: "Fácil", k: 1 },
    { n: "Sebas", s: 48, lv: "Voz", d: "Fácil", k: 1 },
  ];
  const TABS = ["Todos", "Fácil", "Intermedio", "Difícil"];
  const pad = (i) => String(i).padStart(2, "0");
  const tabs = () => `<div class="rk-tabs">${TABS.map((t, i) => `<b class="${i === 0 ? "on" : ""}">${t}</b>`).join("")}</div>`;

  /* Barras de dificultad (mismo lenguaje que «Elige tu desafío») */
  const bars = (k) => `<span class="dbars">${[1, 2, 3].map(i => `<i class="${i <= k ? "f" : ""}"></i>`).join("")}</span>`;

  /* Corona lineal para el 1.er lugar (trazo del color del texto, misma familia que los íconos de «Cómo funciona») */
  const crown = (cls) => `<svg class="${cls}" viewBox="0 0 48 40" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M6 16l9 8 9-15 9 15 9-8-4 18H10z"/><path d="M10 38h28"/>
    <circle cx="6" cy="12" r="2.4"/><circle cx="24" cy="5" r="2.4"/><circle cx="42" cy="12" r="2.4"/></svg>`;

  /* Temporizadores rastreados para poder cancelarlos todos */
  function timers() {
    let t = [], r = [];
    return {
      after(ms, fn) { t.push(setTimeout(fn, ms)); },
      raf(fn) { r.push(requestAnimationFrame(fn)); },
      clear() { t.forEach(clearTimeout); r.forEach(cancelAnimationFrame); t = []; r = []; },
    };
  }
  function countUp(tm, el, to, dur, delay) {
    el.textContent = "0";
    tm.after(delay, () => {
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
        if (p < 1) tm.raf(step);
      };
      tm.raf(step);
    });
  }
  function restart(root) { root.classList.remove("go"); void root.offsetWidth; root.classList.add("go"); }

  /* Centro de un elemento en coordenadas del escenario (no le afectan las transformaciones de entrada) */
  function centerOf(el, root) {
    let x = el.offsetWidth / 2, y = el.offsetHeight / 2, e = el;
    while (e && e !== root) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
    return [x, y];
  }
  /* Lienzo de efectos (uno por variante), detrás del contenido para no tapar textos */
  function fxCanvas(root) {
    let cv = root.querySelector("canvas.rk-fx");
    if (!cv) { cv = document.createElement("canvas"); cv.className = "rk-fx"; cv.width = 1080; cv.height = 1920; root.insertBefore(cv, root.firstChild); }
    const ctx = cv.getContext("2d"); ctx.clearRect(0, 0, 1080, 1920);
    return ctx;
  }
  /* Estallido de celebración: puntos y anillos blancos que salen del centro y caen suave */
  function burst(tm, root, cx, cy, n = 34, spread = 1) {
    const ctx = fxCanvas(root);
    const ps = Array.from({ length: n }, (_, i) => ({
      a: (i / n) * Math.PI * 2 + Math.random() * 0.35,
      sp: (200 + Math.random() * 320) * spread,
      r: 4 + Math.random() * 7,
      ring: Math.random() < 0.3,
    }));
    const t0 = performance.now(), dur = 1400;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      ctx.clearRect(0, 0, 1080, 1920);
      ps.forEach(q => {
        const x = cx + Math.cos(q.a) * q.sp * e, y = cy + Math.sin(q.a) * q.sp * e + 140 * p * p;
        ctx.globalAlpha = Math.max(0, 1 - p * p);
        ctx.beginPath(); ctx.arc(x, y, q.r * (1 - p * 0.4), 0, Math.PI * 2);
        if (q.ring) { ctx.lineWidth = 3; ctx.strokeStyle = "#fff"; ctx.stroke(); } else { ctx.fillStyle = "#fff"; ctx.fill(); }
      });
      ctx.globalAlpha = 1;
      if (p < 1) tm.raf(step); else ctx.clearRect(0, 0, 1080, 1920);
    };
    tm.raf(step);
  }

  /* CSS común (cabecera, pestañas, barras, TÚ, botón), prefijado por variante */
  const common = (P) => `
    ${P} { color: #fff; font-family: "Neo Sans"; font-weight: 400; }
    ${P} * { font-weight: 400; }

    /* Cabecera: eyebrow 32 / título 112 (misma retícula que «Elige tu desafío» y «Nombre») */
    ${P} .eb { position: absolute; left: 96px; right: 96px; top: 232px; margin: 0; text-align: center;
      font: 400 32px "Tondu"; letter-spacing: .2em; text-transform: uppercase; line-height: 1; opacity: .9; }
    ${P} .ttl { position: absolute; left: 96px; right: 96px; top: 296px; margin: 0; text-align: center;
      font: 400 104px "Tondu"; line-height: .92; letter-spacing: .005em; text-transform: uppercase; white-space: nowrap; }

    /* Pestañas: activa en superficie clara, inactivas en verde claro con borde fino */
    ${P} .rk-tabs { position: absolute; left: 96px; right: 96px; top: 448px; display: flex; justify-content: center; gap: 16px; }
    ${P} .rk-tabs b { height: 72px; padding: 6px 30px 0; display: flex; align-items: center; border-radius: 999px;
      font: 400 30px "Tondu"; letter-spacing: .08em; text-transform: uppercase; line-height: 1; white-space: nowrap;
      background: var(--acento); color: #fff; border: 2px solid rgba(255,255,255,.4); }
    ${P} .rk-tabs b.on { background: var(--superficie); color: var(--superficie-texto); border: 3px solid #fff;
      box-shadow: 0 8px 0 rgba(0,92,98,.25); }

    ${P} .dbars { display: inline-flex; gap: 4px; align-items: flex-end; height: 28px; flex: none; }
    ${P} .dbars i { display: block; width: 9px; border-radius: 3px; background: currentColor; opacity: .32; }
    ${P} .dbars i:nth-child(1) { height: 11px; }
    ${P} .dbars i:nth-child(2) { height: 19px; }
    ${P} .dbars i:nth-child(3) { height: 28px; }
    ${P} .dbars i.f { opacity: 1; }
    ${P} .you { display: inline-block; font: 400 28px "Tondu"; letter-spacing: .1em; text-transform: uppercase; line-height: 1;
      padding: 9px 16px 5px; border-radius: 999px; background: #0099A2; color: #fff; border: 2px solid #fff; flex: none; }
    ${P} canvas.rk-fx { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; pointer-events: none; }

    /* Botón principal: tamaño y posición los da index.html (132 de alto, Tondu 46, top 1640) */
    ${P} .cta { opacity: 0; }
    ${P}.go .cta { animation: rk-fade .6s ease-out 1.5s forwards; }
    @keyframes rk-fade { to { opacity: 1; } }
    @keyframes rk-up { from { opacity: 0; transform: translateY(32px); } to { opacity: 1; transform: none; } }
    @keyframes rk-left { from { opacity: 0; transform: translateX(80px); } to { opacity: 1; transform: none; } }
    @keyframes rk-pop { 0% { opacity: 0; transform: scale(.4); } 70% { opacity: 1; transform: scale(1.12); } 100% { opacity: 1; transform: scale(1); } }
    @keyframes rk-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
    @keyframes rk-spin { to { transform: translate(-50%, -50%) rotate(360deg); } }
    @keyframes rk-glow { from { opacity: 0; } to { opacity: 1; } }
    @keyframes rk-ring { 0% { opacity: .9; transform: scale(1); } 100% { opacity: 0; transform: scale(1.5); } }

    /* Entrada de la cabecera */
    ${P} .eb, ${P} .ttl, ${P} .rk-tabs { opacity: 0; }
    ${P}.go .eb { animation: rk-up .6s cubic-bezier(.2,.8,.2,1) 0s both; }
    ${P}.go .ttl { animation: rk-up .6s cubic-bezier(.2,.8,.2,1) .08s both; }
    ${P}.go .rk-tabs { animation: rk-up .6s cubic-bezier(.2,.8,.2,1) .16s both; }
  `;

  /* =====================================================================
   * V1 · Podio + lista
   * ===================================================================== */
  const P1 = ".v-ranking-v1";
  const podCol = (r, pos, cls) => `
    <div class="col ${cls} ${r.me ? "me" : ""}">
      ${pos === 1 ? crown("crown") : ""}
      <div class="av"><span>${r.n[0]}</span>${r.me ? `<b class="you">Tú</b><i class="rk-ring"></i><i class="rk-ring r2"></i>` : ""}</div>
      <div class="nm">${r.n}</div>
      <div class="sc"><span class="num" data-to="${r.s}">${r.s}</span><small>pts</small></div>
      <div class="lv">${r.lv}${bars(r.k)}</div>
      <div class="base"><div class="blk"><span>${pos}</span></div></div>
    </div>`;
  const v1 = {
    id: "v1",
    label: "1 · Podio + lista",
    html: `
      <div class="eb">Ranking de hoy</div>
      <div class="ttl">TOP <span class="em">DEL DÍA</span></div>
      ${tabs()}
      <div class="podium">
        <i class="rays"></i>
        ${podCol(DATA[1], 2, "c2")}${podCol(DATA[0], 1, "c1")}${podCol(DATA[2], 3, "c3")}
      </div>
      <div class="rk-list">
        ${DATA.slice(3, 6).map((r, i) => `
          <div class="row ${i % 2 === 0 ? "z" : ""}" style="--i:${i}">
            <span class="pos">${pad(i + 4)}</span>
            <span class="nm">${r.n}</span>
            ${bars(r.k)}
            <span class="lv">${r.lv}</span>
            <span class="sc">${r.s}</span>
          </div>`).join("")}
      </div>
      <button class="cta">JUGAR DE NUEVO</button>`,
    css: common(P1) + `
      ${P1} .podium { position: absolute; left: 96px; right: 96px; top: 552px; height: 648px; }
      ${P1} .rays { position: absolute; left: 444px; top: 160px; width: 560px; height: 560px; border-radius: 50%; pointer-events: none; opacity: 0;
        transform: translate(-50%, -50%);
        background: radial-gradient(circle, rgba(255,255,255,.22) 0, rgba(255,255,255,0) 46%),
          repeating-conic-gradient(from 0deg, rgba(255,255,255,.11) 0deg 6deg, rgba(255,255,255,0) 6deg 22.5deg);
        -webkit-mask: radial-gradient(circle, rgba(255,255,255,1) 18%, rgba(255,255,255,0) 68%);
                mask: radial-gradient(circle, rgba(255,255,255,1) 18%, rgba(255,255,255,0) 68%); }
      ${P1} .col { position: absolute; bottom: 0; width: 280px; display: flex; flex-direction: column; align-items: center; }
      ${P1} .c2 { left: 0; } ${P1} .c1 { left: 304px; } ${P1} .c3 { left: 608px; }
      ${P1} .crown { width: 96px; height: 80px; margin-bottom: 16px; }
      ${P1} .av { position: relative; width: 120px; height: 120px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
        border: 4px solid #fff; background: var(--acento); font: 400 56px "Tondu"; text-transform: uppercase; }
      ${P1} .av span { padding-top: 6px; }
      ${P1} .c1 .av { width: 144px; height: 144px; font-size: 68px; border-width: 5px; }
      ${P1} .me .av { background: var(--superficie); color: var(--superficie-texto); box-shadow: 0 8px 0 rgba(0,92,98,.25); }
      ${P1} .me .you { position: absolute; right: -48px; top: -12px; }
      /* Con superficie verde, "tú" se invierte a blanco para seguir destacando sobre el verde de los demás */
      body[data-superficie="verde"] ${P1} .me .av, body[data-superficie="verde"] ${P1} .me .blk { background: #fff; color: #0099A2; }
      ${P1} .rk-ring { position: absolute; inset: -4px; border-radius: 50%; border: 4px solid #fff; opacity: 0; pointer-events: none; }
      ${P1} .nm { margin-top: 16px; font: 400 40px "Neo Sans"; line-height: 1.1; white-space: nowrap; }
      ${P1} .sc { margin-top: 4px; display: flex; align-items: baseline; gap: 8px; font: 400 72px "Tondu"; line-height: .95; font-variant-numeric: tabular-nums; }
      ${P1} .c1 .sc { font-size: 84px; }
      ${P1} .sc small { font: 400 28px "Tondu"; letter-spacing: .1em; text-transform: uppercase; opacity: .85; }
      ${P1} .lv { margin-top: 8px; display: flex; align-items: center; gap: 10px; font: 400 28px "Neo Sans"; line-height: 1; padding: 8px 18px;
        border-radius: 999px; border: 2px solid rgba(255,255,255,.6); white-space: nowrap; }
      ${P1} .base { margin-top: 24px; width: 100%; overflow: hidden; border-radius: 32px 32px 0 0; }
      ${P1} .blk { height: 100%; display: flex; justify-content: center; padding-top: 16px; border-radius: 32px 32px 0 0;
        background: var(--acento); border: 2px solid rgba(255,255,255,.45); border-bottom: 0;
        font: 400 72px "Tondu"; line-height: .9; }
      ${P1} .c1 .base { height: 168px; } ${P1} .c2 .base { height: 120px; } ${P1} .c3 .base { height: 88px; }
      ${P1} .c3 .blk { font-size: 60px; }
      ${P1} .c1 .blk { font-size: 88px; border: 3px solid #fff; border-bottom: 0; }
      ${P1} .me .blk { background: var(--superficie); color: var(--superficie-texto); border: 3px solid #fff; border-bottom: 0; }

      /* Lista 4.º–6.º: filas alternas en verde claro */
      ${P1} .rk-list { position: absolute; left: 96px; right: 96px; top: 1248px; display: flex; flex-direction: column; gap: 8px; }
      ${P1} .row { position: relative; display: flex; align-items: center; height: 88px; gap: 24px; padding: 0 32px; border-radius: 24px;
        border: 2px solid transparent; }
      ${P1} .row.z { background: var(--acento); border-color: rgba(255,255,255,.35); }
      ${P1} .row .pos { width: 56px; font: 400 36px "Tondu"; opacity: .8; padding-top: 6px; }
      ${P1} .row .nm { margin: 0; flex: 1; font: 400 40px "Neo Sans"; }
      ${P1} .row .lv { display: block; margin: 0; padding: 0; border: 0; width: 200px; font: 400 30px "Neo Sans"; opacity: .9; }
      ${P1} .row .sc { margin: 0; width: 96px; justify-content: flex-end; font: 400 52px "Tondu"; padding-top: 6px; }

      /* Entrada */
      ${P1} .col > :not(.base), ${P1} .row, ${P1} .you { opacity: 0; }
      ${P1} .blk { transform: translateY(101%); }
      ${P1}.go .blk { transition: transform .7s cubic-bezier(.2,.9,.25,1); transform: none; }
      ${P1}.go .c3 .blk { transition-delay: .25s; } ${P1}.go .c2 .blk { transition-delay: .4s; } ${P1}.go .c1 .blk { transition-delay: .55s; }
      ${P1}.go .c3 > :not(.base) { animation: rk-up .55s cubic-bezier(.2,.8,.2,1) .5s both; }
      ${P1}.go .c2 > :not(.base) { animation: rk-up .55s cubic-bezier(.2,.8,.2,1) .65s both; }
      ${P1}.go .c1 > :not(.base) { animation: rk-up .55s cubic-bezier(.2,.8,.2,1) .8s both; }
      ${P1}.go .c1 > .crown { animation: rk-up .55s cubic-bezier(.2,.8,.2,1) .8s both, rk-float 3.2s ease-in-out 1.5s infinite; }
      ${P1}.go .rays { animation: rk-glow .9s ease-out 1s both, rk-spin 40s linear 1s infinite; }
      ${P1}.go .row { animation: rk-up .5s cubic-bezier(.2,.8,.2,1) calc(1.05s + var(--i) * .08s) both; }
      ${P1}.go .me .you { animation: rk-pop .5s cubic-bezier(.2,.9,.3,1.3) 1.75s both; }
      ${P1}.go .me .rk-ring { animation: rk-ring 1.3s ease-out 1.8s 2; }
      ${P1}.go .me .rk-ring.r2 { animation-delay: 2.3s; }
    `,
    tm: timers(),
    onShow(root) {
      this.tm.clear();
      restart(root);
      root.querySelectorAll(".podium .num").forEach((el, i) => countUp(this.tm, el, +el.dataset.to, 900, [700, 950, 550][i]));
      fxCanvas(root);
      /* Los rayos se centran en el avatar del 1.º */
      const c1 = root.querySelector(".c1"), av1 = c1.querySelector(".av");
      const rays = root.querySelector(".rays");
      rays.style.left = (c1.offsetLeft + av1.offsetLeft + av1.offsetWidth / 2) + "px";
      rays.style.top = (c1.offsetTop + av1.offsetTop + av1.offsetHeight / 2) + "px";
      const meAv = root.querySelector(".me .av");
      this.tm.after(1780, () => { const [x, y] = centerOf(meAv, root); burst(this.tm, root, x, y, 28, .75); });
    },
    onHide() { this.tm.clear(); },
  };

  /* =====================================================================
   * V2 · Top 5 con filas amplias
   * ===================================================================== */
  const P2 = ".v-ranking-v2";
  const v2 = {
    id: "v2",
    label: "2 · Top 5 amplio",
    html: `
      <div class="eb">Ranking de hoy</div>
      <div class="ttl">TOP DEL DÍA</div>
      ${tabs()}
      <div class="rk-list">
        ${DATA.slice(0, 5).map((r, i) => `
          <div class="row ${r.me ? "me" : ""} ${i === 0 ? "first" : ""}" style="--i:${i}">
            <div class="pos">${i === 0 ? crown("crown") : ""}<span>${i + 1}</span></div>
            <div class="info">
              <div class="nm">${r.n}${r.me ? ` <b class="you">Tú</b>` : ""}</div>
              <div class="meta"><span class="chip">${r.lv}</span>${bars(r.k)}<span class="dif">${r.d}</span></div>
            </div>
            <div class="sc"><span class="num" data-to="${r.s}">${r.s}</span><small>pts</small></div>
          </div>`).join("")}
      </div>
      <p class="foot">¡Quedaste de segundo!<br>A solo 2 puntos del primer lugar.</p>
      <button class="cta">JUGAR DE NUEVO</button>`,
    css: common(P2) + `
      ${P2} .rk-list { position: absolute; left: 96px; right: 96px; top: 568px; display: flex; flex-direction: column; gap: 24px; }
      ${P2} .row { position: relative; overflow: hidden; display: flex; align-items: center; gap: 32px; height: 144px; padding: 0 40px;
        border-radius: 32px; background: var(--acento); border: 2px solid rgba(255,255,255,.4); box-shadow: 0 8px 0 rgba(0,92,98,.2);
        transition: background .5s, color .5s, border-color .5s, box-shadow .5s; }
      ${P2} .pos { position: relative; flex: none; width: 88px; height: 88px; border-radius: 50%; border: 3px solid #fff;
        display: flex; align-items: center; justify-content: center; font: 400 48px "Tondu"; }
      ${P2} .pos span { padding-top: 6px; }
      /* 1.er lugar: medalla llena con corona lineal encima */
      ${P2} .first .pos { background: #fff; color: #0099A2; box-shadow: 0 6px 0 rgba(0,92,98,.25); } /* medalla siempre blanca: se distingue también con superficie verde */
      ${P2} .first .crown { position: absolute; left: 50%; top: -34px; width: 48px; height: 40px; margin-left: -24px; color: #fff; }
      ${P2} .first { overflow: visible; }
      ${P2} .info { flex: 1; min-width: 0; }
      ${P2} .nm { display: flex; align-items: center; gap: 16px; font: 400 48px "Neo Sans"; line-height: 1.05; white-space: nowrap; }
      ${P2} .meta { margin-top: 14px; display: flex; align-items: center; gap: 16px; }
      ${P2} .chip { font: 400 28px "Tondu"; letter-spacing: .06em; text-transform: uppercase; line-height: 1; padding: 9px 16px 5px;
        border-radius: 999px; border: 2px solid currentColor; white-space: nowrap; }
      ${P2} .dif { font: 400 30px "Neo Sans"; opacity: .9; }
      ${P2} .sc { flex: none; display: flex; flex-direction: column; align-items: flex-end; }
      ${P2} .sc .num { font: 400 88px "Tondu"; line-height: .9; font-variant-numeric: tabular-nums; }
      ${P2} .sc small { font: 400 28px "Tondu"; letter-spacing: .18em; text-transform: uppercase; opacity: .85; margin-top: 4px; }
      ${P2}.go .crown { animation: rk-float 3.2s ease-in-out 1.2s infinite; }
      /* Tu fila se ilumina con la superficie clara */
      ${P2} .row.me.lit { background: var(--superficie); color: var(--superficie-texto); border: 4px solid #fff; box-shadow: 0 12px 0 rgba(0,92,98,.28); }
      ${P2} .row.me.lit .pos { border-color: currentColor; }
      body[data-superficie="verde"] ${P2} .row.me.lit { background: #fff; color: #0099A2; } /* en verde, tu fila se invierte a blanco */
      ${P2} .row.me::after { content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 40%; pointer-events: none;
        background: linear-gradient(100deg, rgba(255,255,255,0), rgba(255,255,255,.3), rgba(255,255,255,0)); transform: translateX(-120%); }
      ${P2} .row.me.lit::after { transition: transform 1.1s cubic-bezier(.3,.6,.3,1) .15s; transform: translateX(320%); }
      ${P2} .foot { position: absolute; left: 96px; right: 96px; top: 1416px; margin: 0; text-align: center; font: 400 38px "Neo Sans"; line-height: 1.3; opacity: 0; }

      ${P2} .row, ${P2} .you { opacity: 0; }
      ${P2}.go .row { animation: rk-left .6s cubic-bezier(.2,.85,.25,1) calc(.3s + var(--i) * .11s) both; }
      ${P2}.go .row.me .you { animation: rk-pop .5s cubic-bezier(.2,.9,.3,1.3) 1.5s both; }
      ${P2}.go .foot { animation: rk-fade .6s ease-out 1.6s forwards; }
    `,
    tm: timers(),
    onShow(root) {
      this.tm.clear();
      restart(root);
      root.querySelectorAll(".num").forEach((el, i) => countUp(this.tm, el, +el.dataset.to, 800, 350 + i * 110));
      const me = root.querySelector(".row.me");
      me.classList.remove("lit");
      this.tm.after(1350, () => me.classList.add("lit"));
      fxCanvas(root);
      this.tm.after(1520, () => { const [x, y] = centerOf(me.querySelector(".you"), root); burst(this.tm, root, x, y, 28, .7); });
    },
    onHide() { this.tm.clear(); },
  };

  /* =====================================================================
   * V3 · Tabla limpia
   * ===================================================================== */
  const P3 = ".v-ranking-v3";
  const v3 = {
    id: "v3",
    label: "3 · Tabla limpia",
    html: `
      <div class="eb">Ranking</div>
      <div class="ttl">TOP DEL DÍA</div>
      <p class="sub">8 jugadores hoy</p>
      ${tabs()}
      <div class="tbl">
        <div class="th"><span class="pos">#</span><span class="nm">Jugador</span><span class="lvh">Nivel</span><span class="sc">Pts</span></div>
        <div class="hl"></div>
        ${DATA.map((r, i) => `
          <div class="tr ${r.me ? "me" : ""} ${i % 2 === 0 ? "z" : ""} ${i === 0 ? "first" : ""}" style="--i:${i}">
            <span class="band"></span>
            <span class="pos">${pad(i + 1)}</span>
            <span class="nm">${r.n}${r.me ? ` <b class="you">Tú</b>` : ""}${i === 0 ? crown("crown") : ""}</span>
            ${bars(r.k)}
            <span class="lv">${r.lv}</span>
            <span class="sc" data-to="${r.s}">${r.s}</span>
          </div>`).join("")}
      </div>
      <div class="legend">${["Fácil", "Intermedio", "Difícil"].map((t, i) => `<span>${bars(i + 1)}${t}</span>`).join("")}</div>
      <button class="cta">JUGAR DE NUEVO</button>`,
    css: common(P3) + `
      ${P3} .ttl { top: 288px; }
      ${P3} .sub { position: absolute; left: 96px; right: 96px; top: 400px; margin: 0; text-align: center; font: 400 38px "Neo Sans"; line-height: 1; opacity: .9; }
      ${P3} .rk-tabs { top: 480px; }

      ${P3} .tbl { position: absolute; left: 96px; right: 96px; top: 592px; }
      ${P3} .th, ${P3} .tr { position: relative; display: flex; align-items: center; gap: 20px; padding: 0 28px; }
      ${P3} .th { height: 56px; font: 400 28px "Tondu"; letter-spacing: .16em; text-transform: uppercase; opacity: .8; }
      ${P3} .hl { height: 3px; border-radius: 3px; background: #fff; margin-bottom: 8px; }
      ${P3} .tr { height: 96px; border-radius: 24px; border: 2px solid transparent; }
      /* Filas alternas en verde claro con borde fino para separarse del teal */
      ${P3} .tr.z { background: var(--acento); border-color: rgba(255,255,255,.35); }
      ${P3} .tr > :not(.band) { position: relative; }
      ${P3} .pos { width: 64px; flex: none; }
      ${P3} .tr .pos { font: 400 40px "Tondu"; opacity: .85; padding-top: 6px; }
      ${P3} .nm { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; white-space: nowrap; }
      ${P3} .tr .nm { font: 400 40px "Neo Sans"; }
      ${P3} .lvh { width: 266px; flex: none; }
      ${P3} .lv { width: 206px; flex: none; font: 400 30px "Neo Sans"; opacity: .9; white-space: nowrap; }
      ${P3} .tr .dbars { width: 40px; justify-content: flex-start; }
      ${P3} .sc { width: 104px; flex: none; text-align: right; }
      ${P3} .tr .sc { font: 400 56px "Tondu"; padding-top: 8px; font-variant-numeric: tabular-nums; }
      ${P3} .crown { width: 48px; height: 40px; flex: none; margin-top: -6px; }
      ${P3}.go .crown { animation: rk-float 3.2s ease-in-out 1.2s infinite; }
      /* Tu fila: banda en superficie clara que entra de izquierda a derecha */
      ${P3} .band { position: absolute; left: -2px; right: -2px; top: -2px; bottom: -2px; border-radius: 24px; background: var(--superficie);
        box-shadow: 0 10px 0 rgba(0,92,98,.25), inset 0 0 0 3px #fff; clip-path: inset(0 100% 0 0 round 24px); }
      ${P3} .tr.me { transition: color .4s; }
      ${P3} .tr.me .pos, ${P3} .tr.me .lv { opacity: 1; }
      ${P3} .legend { position: absolute; left: 96px; right: 96px; top: 1480px; display: flex; justify-content: center; gap: 48px; font: 400 30px "Neo Sans"; opacity: 0; }
      ${P3} .legend span { display: flex; align-items: center; gap: 12px; opacity: .9; }

      ${P3} .sub, ${P3} .th, ${P3} .tr, ${P3} .you { opacity: 0; }
      ${P3} .hl { clip-path: inset(0 100% 0 0); }
      ${P3}.go .sub { animation: rk-up .6s cubic-bezier(.2,.8,.2,1) .12s both; }
      ${P3}.go .th { animation: rk-fade .5s ease-out .3s forwards; }
      ${P3}.go .hl { transition: clip-path .8s cubic-bezier(.6,0,.2,1) .3s; clip-path: inset(0 0 0 0); }
      ${P3}.go .tr { animation: rk-up .5s cubic-bezier(.2,.8,.2,1) calc(.45s + var(--i) * .07s) both; }
      ${P3}.go .tr.me .band { transition: clip-path .7s cubic-bezier(.6,0,.2,1) 1.25s; clip-path: inset(0 0 0 0 round 24px); }
      ${P3}.go .tr.me { color: var(--superficie-texto); transition: color .3s 1.45s; }
      body[data-superficie="verde"] ${P3} .band { background: #fff; } /* en verde, tu banda se invierte a blanco */
      body[data-superficie="verde"] ${P3}.go .tr.me { color: #0099A2; }
      ${P3}.go .tr.me .you { animation: rk-pop .5s cubic-bezier(.2,.9,.3,1.3) 1.75s both; }
      ${P3}.go .legend { animation: rk-fade .6s ease-out 1.3s forwards; }
    `,
    tm: timers(),
    onShow(root) {
      this.tm.clear();
      restart(root);
      fxCanvas(root);
      root.querySelectorAll(".tr .sc").forEach((el, i) => countUp(this.tm, el, +el.dataset.to, 700, 450 + i * 70));
      const you = root.querySelector(".tr.me .you");
      this.tm.after(1800, () => { const [x, y] = centerOf(you, root); burst(this.tm, root, x, y, 28, .7); });
    },
    onHide() { this.tm.clear(); },
  };

  registerVariants("ranking", [v1, v2, v3]);
})();
