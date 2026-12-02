/* eslint-disable */
// @ts-nocheck
/*
 * COPIA LITERAL del mockup aprobado (docs/mockups/parts/ranking.js · variante «Tabla limpia»).
 * Mismo HTML, CSS y animación; solo cambian las rutas de imágenes (/brand/)
 * y la fuente de los datos (filas reales del día (Supabase o respaldo local), pestaña activa y conteo de jugadores).
 * Si cambias el mockup, vuelve a copiarlo aquí.
 */
/**
 * @param {{ DATA: {n:string,s:number,lv:string,d:string,k:number,me?:boolean}[], TAB: number, SUB: string }} cfg
 */
export function crearTablaLimpia(cfg) {
  const DATA = cfg.DATA, TAB = cfg.TAB, SUB = cfg.SUB;
  const TABS = ["Todos", "Fácil", "Intermedio", "Difícil"];
  const pad = (i) => String(i).padStart(2, "0");
  const tabs = () => `<div class="rk-tabs">${TABS.map((t, i) => `<b class="${i === TAB ? "on" : ""}" data-tab="${i}">${t}</b>`).join("")}</div>`;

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

  const P3 = ".v-ranking-v3";
  const v3 = {
    id: "v3",
    label: "3 · Tabla limpia",
    html: `
      <div class="eb">Ranking</div>
      <div class="ttl">TOP DEL DÍA</div>
      <p class="sub">${SUB}</p>
      ${tabs()}
      <div class="tbl">
        <div class="th"><span class="pos">#</span><span class="nm">Jugador</span><span class="lvh">Nivel</span><span class="sc">Pts</span></div>
        <div class="hl"></div>
        ${DATA.map((r, i) => `
          <div class="tr ${r.me ? "me" : ""} ${i % 2 === 0 ? "z" : ""} ${i === 0 ? "first" : ""}" style="--i:${i}">
            <span class="band"></span>
            <span class="pos">${pad(r.pos || i + 1)}</span>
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
      this.tm.after(1800, () => { if (!you) return; const [x, y] = centerOf(you, root); burst(this.tm, root, x, y, 28, .7); });
    },
    onHide() { this.tm.clear(); },
  };
  return v3;
}
