/* eslint-disable */
// @ts-nocheck
/*
 * COPIA LITERAL del mockup aprobado (docs/mockups/parts/juego.js · variante «Arco de potencia»).
 * Mismo HTML, CSS y animación; solo cambian las rutas de imágenes (/brand/)
 * y la fuente de los datos (el nivel, el pico, los puntos y el tiempo vienen del micrófono real: app/play/page.tsx llama a los mismos hooks que la simulación (reset, count, go, level, end, frame)).
 * Si cambias el mockup, vuelve a copiarlo aquí.
 */
/**
 * @param {{ LV: [string, number][], MULT: number, T_GAME: number, CHIP: string }} cfg
 *   LV: niveles [nombre en mayúsculas, mínimo en escala 0–100]; MULT: multiplicador;
 *   T_GAME: segundos de grito; CHIP: texto del chip («Difícil · x2»).
 */
export function crearArcoPotencia(cfg) {
  const LV = cfg.LV, MULT = cfg.MULT, T_GAME = cfg.T_GAME, CHIP = cfg.CHIP;
  const TH = LV.slice(1).map((l) => l[1]); // umbrales en escala 0–100
  const HOOKS = { h: null };
  /* En el mockup, engine() simulaba un grito; aquí solo entrega los hooks a la página. */
  function engine(h) {
    return { start() { HOOKS.h = h; }, stop() { HOOKS.h = null; } };
  }
  /* ===================== Utilidades ===================== */
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  function fit(span, maxW, base) {
    span.style.fontSize = base + "px";
    const w = span.offsetWidth;
    if (w > maxW) span.style.fontSize = Math.floor(base * maxW / w) + "px";
  }
  const setText = (el, s) => { s = String(s); if (el.textContent !== s) el.textContent = s; };
  const polar = (cx, cy, r, deg) => [cx + r * Math.cos(deg * Math.PI / 180), cy + r * Math.sin(deg * Math.PI / 180)];
  const fmt = (n) => (Math.round(n * 100) / 100).toFixed(2);

  /* Partículas y anillos (solo blanco con transparencia) */
  function FX() { return { p: [], r: [] }; }
  function ring(fx, x, y, r, v, w, a, life) { if (fx.r.length < 60) fx.r.push({ x, y, r, v, w, a, life, t: 0 }); }
  function spark(fx, x, y, vx, vy, life, size, a, grav) { if (fx.p.length < 520) fx.p.push({ x, y, vx, vy, life, t: 0, size, a, g: grav || 0 }); }
  function burst(fx, x, y, n, sp, r0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = sp * (0.35 + Math.random() * 0.9), r = r0 || 0;
      spark(fx, x + Math.cos(a) * r, y + Math.sin(a) * r, Math.cos(a) * s, Math.sin(a) * s, 0.6 + Math.random() * 0.7, 3 + Math.random() * 8, 0.95);
    }
  }
  function drawFX(fx, ctx, dt) {
    for (let i = fx.r.length - 1; i >= 0; i--) {
      const o = fx.r[i]; o.t += dt; o.r += o.v * dt;
      const k = o.t / o.life;
      if (k >= 1) { fx.r.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(255,255,255,${(o.a * (1 - k) * (1 - k)).toFixed(3)})`;
      ctx.lineWidth = o.w * (1 - 0.6 * k);
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = "#fff";
    for (let i = fx.p.length - 1; i >= 0; i--) {
      const o = fx.p[i]; o.t += dt;
      const k = o.t / o.life;
      if (k >= 1) { fx.p.splice(i, 1); continue; }
      o.vx *= 0.985; o.vy = o.vy * 0.985 + o.g * dt; o.x += o.vx * dt; o.y += o.vy * dt;
      ctx.globalAlpha = o.a * (1 - k);
      ctx.beginPath(); ctx.arc(o.x, o.y, o.size * (1 - 0.5 * k), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* CSS común (prefijado por variante) */
  function commonCSS(v) {
    const P = `.v-juego-${v}`, K = `jg-${v}`;
    return `
${P} { overflow: hidden; color: #fff; }
${P} .cam { position: absolute; inset: 0; transition: opacity .35s; }
${P} .cam.dim .dimmable { opacity: .22; }
${P} .dimmable { transition: opacity .35s; }
${P} .cam.hit { animation: ${K}-hit .55s cubic-bezier(.2,.8,.3,1); }
@keyframes ${K}-hit {
  0% { transform: scale(1.05); } 12% { transform: scale(1.04) translate(-16px, 9px); }
  26% { transform: scale(1.03) translate(14px, -11px); } 40% { transform: scale(1.02) translate(-9px, 7px); }
  56% { transform: scale(1.01) translate(5px, -4px); } 100% { transform: none; } }
${P} canvas.fxc { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; }
${P} .t { font-family: "Tondu"; font-weight: 400; text-transform: uppercase; line-height: .92; white-space: nowrap; }
${P} .glow { position: absolute; inset: 0; pointer-events: none; opacity: 0; box-shadow: inset 0 0 200px 60px rgba(255,255,255,.55); }
${P} .flash { position: absolute; inset: 0; pointer-events: none; opacity: 0;
  background: radial-gradient(circle at 50% 46%, rgba(255,255,255,.8), rgba(255,255,255,.18) 55%, rgba(255,255,255,0) 80%); }
${P} .flash.go { animation: ${K}-flash .6s ease-out; }
@keyframes ${K}-flash { 0% { opacity: 1; } 100% { opacity: 0; } }
${P} .chip { position: absolute; left: 50%; top: 66px; transform: translateX(-50%); font: 400 32px "Tondu"; letter-spacing: .2em;
  background: var(--acento, #1FA4A8); border: 3px solid rgba(255,255,255,.85); border-radius: 999px; padding: 16px 32px 10px 38px;
  box-shadow: 0 6px 0 rgba(0,92,98,.22); text-transform: uppercase; white-space: nowrap; }
${P} .ov { position: absolute; left: 0; right: 0; text-align: center; pointer-events: none; opacity: 0; }
${P} .ov span { display: inline-block; text-shadow: 0 12px 0 rgba(0,92,98,.28); }
${P} .ov.go { animation: ${K}-slam .5s cubic-bezier(.2,1.3,.4,1) forwards; }
${P} .ov.go2 { animation: ${K}-slam2 .8s cubic-bezier(.2,1.3,.4,1) forwards; }
${P} .ov.stay { animation: ${K}-stay .7s cubic-bezier(.2,1.4,.4,1) forwards; }
@keyframes ${K}-slam { 0% { opacity: 0; transform: scale(2.1); } 30% { opacity: 1; transform: scale(.96); }
  45% { transform: scale(1); } 78% { opacity: 1; } 100% { opacity: 0; transform: scale(.82); } }
@keyframes ${K}-slam2 { 0% { opacity: 0; transform: scale(2.2); } 22% { opacity: 1; transform: scale(.95); }
  34% { transform: scale(1); } 70% { opacity: 1; transform: scale(1.02); } 100% { opacity: 0; transform: scale(1.5); } }
@keyframes ${K}-stay { 0% { opacity: 0; transform: scale(2.3); } 35% { opacity: 1; transform: scale(.95); } 100% { opacity: 1; transform: scale(1); } }
${P} .pts, ${P} .ptsl { transition: opacity .25s; }
${P} .lvwrap { position: absolute; left: 0; right: 0; text-align: center; }
${P} .lvname { display: inline-block; transform-origin: 50% 20%; text-shadow: 0 10px 0 rgba(0,92,98,.25); }
${P} .lvname.pop { animation: ${K}-pop .6s cubic-bezier(.2,1.5,.35,1); }
@keyframes ${K}-pop { 0% { transform: scale(1.3); opacity: 0; } 35% { opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
${P} .punch { animation: ${K}-punch .6s cubic-bezier(.2,1.6,.4,1); }
@keyframes ${K}-punch { 0% { transform: scale(1.28); } 100% { transform: scale(1); } }
${P} .urgent { animation: ${K}-urg .5s ease-in-out infinite alternate; }
@keyframes ${K}-urg { 0% { transform: scale(1); } 100% { transform: scale(1.07); } }
${P} .gone { opacity: 0 !important; transform: scale(.6) !important; transition: opacity .25s, transform .25s; }`;
  }
  const overlays = `
    <div class="ov cd"><span class="t">3</span></div>
    <div class="ov gr"><span class="t">¡GRITA!</span></div>
    <div class="ov fin"><span class="t">¡TIEMPO!</span></div>
    <div class="chip">${CHIP}</div>`;

  /* Comportamiento común de cuenta regresiva / ¡GRITA! / nivel */
  function commonHooks(root, o) {
    const cam = root.querySelector(".cam"), flash = root.querySelector(".flash");
    const cd = root.querySelector(".cd"), gr = root.querySelector(".gr"), fin = root.querySelector(".fin");
    const lv = root.querySelector(".lvname");
    fit(gr.firstElementChild, 940, o.grSize);
    fit(fin.firstElementChild, 940, o.finSize);
    return {
      cam, flash, lv,
      reset() {
        [cd, gr, fin].forEach(e => e.classList.remove("go", "go2", "stay"));
        cam.classList.add("dim"); cam.classList.remove("hit");
        setText(lv, LV[0][0]); fit(lv, o.lvW, o.lvSize);
      },
      count(n) { cd.firstElementChild.textContent = n; restart(cd, "go"); },
      go(st) {
        setText(lv, LV[st.lvl][0]); fit(lv, o.lvW, o.lvSize);
        cd.classList.remove("go"); cam.classList.remove("dim");
        restart(gr, "go2"); restart(flash, "go");
      },
      level(i) {
        setText(lv, LV[i][0]); fit(lv, o.lvW, o.lvSize);
        restart(lv, "pop"); restart(cam, "hit"); restart(flash, "go");
      },
      end() { restart(fin, "stay"); restart(flash, "go"); },
    };
  }

  /* ===================================================================
   * V1 · ARCO DE POTENCIA — velocímetro gigante con chispas en la punta,
   * marca de pico, ondas desde el centro y reloj circular abajo.
   * =================================================================== */
  function makeV1() {
    const CX = 540, CY = 900, R = 380, A0 = 150, SW = 240;
    const [sx, sy] = polar(CX, CY, R, A0), [ex, ey] = polar(CX, CY, R, A0 + SW);
    const arc = `M${fmt(sx)} ${fmt(sy)} A${R} ${R} 0 1 1 ${fmt(ex)} ${fmt(ey)}`;
    const ticks = TH.map((s, i) => {
      const a = A0 + SW * s / 100;
      const [x1, y1] = polar(CX, CY, R - 44, a), [x2, y2] = polar(CX, CY, R + 44, a), [lx, ly] = polar(CX, CY, R + 82, a);
      return `<line class="tk" x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}"/>`
        + `<text class="tl" data-i="${i}" x="${fmt(lx)}" y="${fmt(ly + 11)}">${s * MULT}</text>`;
    }).join("");
    let eng, fx, ctx, dv = 0, H, el = {}, lastSec = -1;

    const html = `
      <div class="cam">
        <canvas class="fxc" width="1080" height="1920"></canvas>
        <div class="dimmable">
          <div class="lvwrap" style="top:216px"><span class="t lvname">SUSURRO</span></div>
          <svg class="gauge" viewBox="0 0 1080 1920" width="1080" height="1920">
            <path class="trk-e" d="${arc}"/>
            <path class="trk" d="${arc}" pathLength="1000"/>
            <path class="fill" d="${arc}" pathLength="1000"/>
            ${ticks}
            <g class="pk"><polygon points="${CX + R - 78},${CY - 22} ${CX + R - 78},${CY + 22} ${CX + R - 48},${CY}"/>
              <line x1="${CX + R - 40}" y1="${CY}" x2="${CX + R + 40}" y2="${CY}"/></g>
          </svg>
          <div class="pts t">0</div>
          <div class="ptsl t">Puntos</div>
        </div>
        <div class="timer">
          <svg viewBox="0 0 380 380" width="344" height="344">
            <circle class="ttrk-e" cx="190" cy="190" r="164"/>
            <circle class="ttrk" cx="190" cy="190" r="164"/>
            <circle class="tfill" cx="190" cy="190" r="164" pathLength="1000" transform="rotate(-90 190 190)"/>
          </svg>
          <div class="tnum t">5</div>
          <div class="tlab t">Seg</div>
        </div>
      </div>
      <div class="glow"></div>
      <div class="flash"></div>
      ${overlays}`;

    const P = ".v-juego-v1";
    const css = commonCSS("v1") + `
${P} .lvname { font-size: 120px; }
${P} .gauge { position: absolute; left: 0; top: 0; overflow: visible; }
${P} .gauge path { fill: none; stroke-width: 64; stroke-linecap: round; }
${P} .gauge .trk-e { stroke: rgba(255,255,255,.6); stroke-width: 70; }
${P} .gauge .trk { stroke: var(--acento, #1FA4A8); }
${P} .gauge .fill { stroke: #fff; stroke-dasharray: 1000 1000; stroke-dashoffset: 1000; filter: drop-shadow(0 0 22px rgba(255,255,255,.75)); }
${P} .gauge .tk { stroke: #0099A2; stroke-width: 8; stroke-linecap: round; }
${P} .gauge .tl { font: 400 34px "Tondu"; fill: #fff; text-anchor: middle; opacity: .55; transition: opacity .2s; }
${P} .gauge .tl.on { opacity: 1; }
${P} .gauge .pk polygon { fill: #fff; }
${P} .gauge .pk line { stroke: #DEDDDC; stroke-width: 8; stroke-linecap: round; }
${P} .pts { position: absolute; left: 0; right: 0; top: 742px; text-align: center; font-size: 270px; text-shadow: 0 12px 0 rgba(0,92,98,.25); }
${P} .ptsl { position: absolute; left: 0; right: 0; top: 1008px; text-align: center; font-size: 36px; letter-spacing: .2em; padding-left: .2em; }
${P} .timer { position: absolute; left: 368px; top: 1280px; width: 344px; height: 344px; transition: opacity .25s, transform .25s; }
${P} .timer svg { position: absolute; inset: 0; }
${P} .timer circle { fill: none; stroke-width: 28; }
${P} .timer .ttrk-e { stroke: rgba(255,255,255,.6); stroke-width: 34; }
${P} .timer .ttrk { stroke: var(--acento, #1FA4A8); }
${P} .timer .tfill { stroke: #fff; stroke-linecap: round; stroke-dasharray: 1000 1000; filter: drop-shadow(0 0 14px rgba(255,255,255,.6)); }
${P} .timer .tnum { position: absolute; left: 0; right: 0; top: 76px; text-align: center; font-size: 160px; }
${P} .timer .tlab { position: absolute; left: 0; right: 0; top: 228px; text-align: center; font-size: 32px; letter-spacing: .2em; padding-left: .2em; opacity: .9; }
${P} .cd { top: 690px; } ${P} .cd span { font-size: 460px; }
${P} .gr { top: 790px; }
${P} .fin { top: 1370px; }`;

    return {
      id: "v1", label: "1 · Arco de potencia", html, css,
      onShow(root) {
        this.onHide();
        ctx = root.querySelector("canvas").getContext("2d");
        fx = FX(); dv = 0; lastSec = -1;
        el = {
          fill: root.querySelector(".gauge .fill"), pk: root.querySelector(".gauge .pk"),
          tl: [...root.querySelectorAll(".gauge .tl")], pts: root.querySelector(".pts"), ptsl: root.querySelector(".ptsl"),
          timer: root.querySelector(".timer"), tfill: root.querySelector(".tfill"), tnum: root.querySelector(".tnum"),
          glow: root.querySelector(".glow"),
        };
        H = commonHooks(root, { grSize: 230, finSize: 190, lvW: 888, lvSize: 120 });
        let ringAcc = 0;
        eng = engine({
          reset() {
            H.reset(); fx = FX(); dv = 0; lastSec = -1;
            el.timer.classList.remove("gone", "urgent"); el.pts.classList.remove("punch");
          },
          count: (n) => H.count(n),
          go: (st) => { H.go(st); ring(fx, CX, CY, 120, 900, 14, .7, 1); },
          level: (i) => {
            H.level(i);
            for (let k = 0; k < 3; k++) ring(fx, CX, CY, 200 + k * 60, 1100 + k * 260, 18 - k * 4, .85, 1.1);
            const [px, py] = polar(CX, CY, R, A0 + SW * dv);
            burst(fx, px, py, 70, 1100); burst(fx, CX, CY, 60, 900, 300);
            restart(el.pts, "punch");
          },
          end: () => {
            H.end(); el.timer.classList.remove("urgent"); el.timer.classList.add("gone");
            ring(fx, CX, 1452, 120, 1000, 16, .8, 1.2); burst(fx, CX, 1452, 80, 1000, 60);
            restart(el.pts, "punch");
          },
          frame: (st, dt) => {
            const target = (st.phase === "end" ? st.peak : st.vol) / 100; // al final el arco queda en el pico
            dv += (target - dv) * Math.min(1, dt * (st.phase === "end" ? 5 : 14));
            el.fill.style.strokeDashoffset = (1000 * (1 - dv)).toFixed(1);
            el.pk.setAttribute("transform", `rotate(${(A0 + SW * st.peak / 100).toFixed(2)} ${CX} ${CY})`);
            el.pk.style.opacity = st.peak > 1 ? 1 : 0;
            setText(el.pts, st.pts);
            // Puntos ocultos en la cuenta y bajo ¡GRITA! (no se montan con el overlay)
            const showPts = !(st.phase === "count" || (st.phase === "game" && st.g < 0.6)) ? "1" : "0";
            el.pts.style.opacity = showPts; el.ptsl.style.opacity = showPts;
            el.tl.forEach((t, i) => t.classList.toggle("on", st.peak >= TH[i]));
            // Reloj
            const frac = st.left / T_GAME;
            el.tfill.style.strokeDashoffset = (1000 * (1 - frac)).toFixed(1);
            const sec = st.phase === "count" ? 5 : Math.max(0, Math.ceil(st.left - 1e-6));
            if (sec !== lastSec) { lastSec = sec; setText(el.tnum, sec); if (st.phase === "game") restart(el.tnum, "punch"); }
            el.timer.classList.toggle("urgent", st.phase === "game" && st.left <= 2);
            el.glow.style.opacity = Math.max(0, (dv - 0.55) * 2).toFixed(3);
            // Efectos: ondas desde el centro y chispas en la punta del arco
            ctx.clearRect(0, 0, 1080, 1920);
            if (st.phase === "game") {
              ringAcc += dt * (0.6 + dv * dv * 9);
              while (ringAcc > 1) { ringAcc -= 1; ring(fx, CX, CY, 330, 420 + dv * 700, 4 + dv * 10, .18 + dv * .45, 1.6); }
              const [px, py] = polar(CX, CY, R, A0 + SW * dv), n = Math.floor(dv * dv * 7 + Math.random());
              const ta = (A0 + SW * dv + 90) * Math.PI / 180;
              for (let k = 0; k < n; k++) {
                const a = ta + (Math.random() - .5) * 1.6, s = 250 + Math.random() * 650 * dv;
                spark(fx, px, py, Math.cos(a) * s, Math.sin(a) * s, .4 + Math.random() * .5, 2 + Math.random() * 6 * dv, .95);
              }
            }
            drawFX(fx, ctx, dt);
          },
        });
        H.reset();
        eng.start();
      },
      onHide() { if (eng) eng.stop(); eng = null; },
    };
  }

  return { variante: makeV1(), hooks: () => HOOKS.h };
}
