/* Gritómetro · Pantalla 04 «Juego» · 3 variantes de alta energía.
 * Demo en loop (~8,4 s): 3·2·1 → ¡GRITA! → 5 s de grito simulado → ¡TIEMPO!
 * Dificultad de ejemplo: Difícil x2 (Susurro 0 · Voz 100 · Grito fuerte 150 · ¡Megagrito! 184 · ¡Legendario! 196 · máx. 200).
 * Solo paleta Noraver (teal, onda, gris, blanco) y sombras rgba(0,92,98,α). Sin negro. */
(function () {
  /* ===================== Simulación compartida ===================== */
  const LV = [["SUSURRO", 0], ["VOZ", 50], ["GRITO FUERTE", 75], ["¡MEGAGRITO!", 92], ["¡LEGENDARIO!", 98]];
  const TH = [50, 75, 92, 98];               // umbrales en escala 0–100 (puntos = ×2)
  const MULT = 2, T_COUNT = 1.5, T_GAME = 5, CYCLE = 8.4;
  const HZ = 120, N = T_GAME * HZ + 1;
  const VOL = new Float32Array(N), PEAK = new Float32Array(N);

  (function build() {
    // Grito natural: arranque, meseta, caída leve, subida, pico y bajón final.
    const K = [[0, 3], [0.22, 28], [0.55, 50], [0.9, 61], [1.25, 55], [1.6, 64], [2.0, 80], [2.35, 74],
      [2.75, 85], [3.15, 90], [3.45, 96], [3.75, 86], [4.15, 92], [4.55, 81], [5, 62]];
    let j = 0;
    for (let i = 0; i < N; i++) {
      const t = i / HZ;
      while (j < K.length - 2 && t > K[j + 1][0]) j++;
      const a = K[j][1], b = K[j + 1][1];
      const u = Math.min(1, Math.max(0, (t - K[j][0]) / (K[j + 1][0] - K[j][0])));
      const e = (1 - Math.cos(u * Math.PI)) / 2;
      const noise = 2.4 * Math.sin(t * 21 + 1.3) + 1.6 * Math.sin(t * 37 + 0.4) + 1.1 * Math.sin(t * 63 + 2.2);
      VOL[i] = Math.max(0, a + (b - a) * e + noise * Math.min(1, t * 3));
    }
    let mx = 0;
    for (let i = 0; i < N; i++) mx = Math.max(mx, VOL[i]);
    const k = 94 / mx; // pico final = 94 → 188 pts → ¡MEGAGRITO!
    let pk = 0;
    for (let i = 0; i < N; i++) { VOL[i] *= k; pk = Math.max(pk, VOL[i]); PEAK[i] = pk; }
  })();

  function sample(g) {
    const x = Math.min(N - 1, Math.max(0, g * HZ)), i = Math.floor(x), f = x - i, i2 = Math.min(N - 1, i + 1);
    return { vol: VOL[i] + (VOL[i2] - VOL[i]) * f, peak: Math.max(PEAK[i], PEAK[i] + (PEAK[i2] - PEAK[i]) * f) };
  }
  function lvlOf(s) { let l = 0; LV.forEach((v, i) => { if (s >= v[1]) l = i; }); return l; }

  // Solo para capturas: ?t=<segundos> adelanta la demo a ese instante del loop.
  const SEEK = Math.max(0, parseFloat(new URLSearchParams(location.search).get("t")) || 0);

  /* Motor: llama a h.reset / h.count(n) / h.go / h.level(i) / h.end / h.frame(st, dt) */
  function engine(h) {
    let raf = 0, t0 = 0, prev = 0, cyc = -1, cnt = 0, started = false, ended = false, lvl = 0;
    function loop(now) {
      const el = (now - t0) / 1000;
      const c = Math.floor(el / CYCLE), T = el - c * CYCLE;
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000)); prev = now;
      if (c !== cyc) { cyc = c; cnt = 0; started = false; ended = false; lvl = 0; h.reset && h.reset(); }
      const st = { phase: "count", g: 0, vol: 0, peak: 0, pts: 0, lvl: 0, left: T_GAME, T, now: now / 1000 };
      if (T < T_COUNT) {
        const n = 3 - Math.floor(T / 0.5);
        if (n !== cnt) { cnt = n; h.count && h.count(n); }
      } else {
        const g = Math.min(T_GAME, T - T_COUNT), s = sample(g);
        st.g = g; st.vol = s.vol; st.peak = s.peak; st.pts = Math.round(s.peak * MULT); st.lvl = lvlOf(s.peak); st.left = T_GAME - g;
        if (T - T_COUNT < T_GAME) {
          st.phase = "game";
          if (!started) { started = true; lvl = st.lvl; h.go && h.go(st); }
          if (st.lvl > lvl) { lvl = st.lvl; h.level && h.level(st.lvl, st); }
        } else {
          st.phase = "end"; st.vol = 0; st.left = 0;
          if (!ended) { ended = true; h.end && h.end(st); }
        }
      }
      h.frame(st, dt);
      raf = requestAnimationFrame(loop);
    }
    return {
      start() { cancelAnimationFrame(raf); prev = performance.now(); t0 = prev - SEEK * 1000; cyc = -1; raf = requestAnimationFrame(loop); },
      stop() { cancelAnimationFrame(raf); raf = 0; },
    };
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
    <div class="chip">Difícil · x2</div>`;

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

  /* ===================================================================
   * V2 · LA OLA QUE SUBE — la pantalla entera se llena con una ola
   * que sube con el volumen, con marcas de umbral, línea de pico
   * y un cronómetro-cápsula que se vacía.
   * =================================================================== */
  function makeV2() {
    const Y = (s) => 1900 - s * 12; // escala 0–100 → altura en pantalla (máx. y=700, debajo de los textos)
    let eng, fx, ctx, dv = 0, splash = 0, H, el = {}, lines = [], bubbles = [], glowK = 0;
    // Colores del selector «Tarjeta clara» (se leen al mostrar y en cada vuelta de la demo)
    let col = { sup: "#FFFFFF", supT: "#0099A2", acc: "#1FA4A8" };
    function readCols() {
      const cs = getComputedStyle(document.documentElement), g = (k, d) => cs.getPropertyValue(k).trim() || d;
      col = { sup: g("--superficie", "#FFFFFF"), supT: g("--superficie-texto", "#0099A2"), acc: g("--acento", "#1FA4A8") };
    }

    const html = `
      <div class="cam">
        <canvas class="fxc" width="1080" height="1920"></canvas>
        <div class="dimmable">
          <div class="lvwrap" style="top:216px"><span class="t lvname">SUSURRO</span></div>
          <div class="pts t">0</div>
          <div class="ptsl t">Puntos</div>
        </div>
        <div class="cap"><span class="t num">5,0</span><span class="t u">S</span><i class="bar"><b></b></i></div>
      </div>
      <div class="glow"></div>
      <div class="flash"></div>
      ${overlays}`;

    const P = ".v-juego-v2";
    const css = commonCSS("v2") + `
${P} .lvname { font-size: 120px; }
${P} .pts { position: absolute; left: 0; right: 0; top: 368px; text-align: center; font-size: 280px; text-shadow: 0 12px 0 rgba(0,92,98,.25); }
${P} .ptsl { position: absolute; left: 0; right: 0; top: 648px; text-align: center; font-size: 36px; letter-spacing: .2em; padding-left: .2em; }
/* Cronómetro-cápsula: usa la superficie clara elegida (blanco / gris / verde claro) con borde fino para separarse del fondo */
${P} .cap { position: absolute; left: 280px; top: 1320px; width: 520px; height: 240px; border-radius: 120px; background: var(--superficie, #fff); color: var(--superficie-texto, #0099A2);
  box-shadow: 0 0 0 3px rgba(255,255,255,.6), 0 14px 0 rgba(0,92,98,.28); display: flex; align-items: center; justify-content: center; gap: 10px; padding-bottom: 56px; transition: opacity .25s, transform .25s; }
${P} .cap .num { font-size: 150px; padding-top: 20px; font-variant-numeric: tabular-nums; }
${P} .cap .u { font-size: 56px; padding-top: 20px; }
${P} .cap .bar { position: absolute; left: 80px; right: 80px; bottom: 36px; height: 16px; border-radius: 8px; background: color-mix(in srgb, currentColor 24%, transparent); overflow: hidden; }
${P} .cap .bar b { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; border-radius: 8px; background: currentColor; }
${P} .cd { top: 300px; } ${P} .cd span { font-size: 460px; }
${P} .gr { top: 420px; }
${P} .fin { top: 1355px; }`;

    function drawWave(now, sY, amp, speed, phase, fill, line) {
      ctx.beginPath();
      ctx.moveTo(0, 1920);
      for (let x = 0; x <= 1080; x += 12) {
        const y = sY + amp * Math.sin(x * 0.0085 + now * speed + phase) + amp * 0.45 * Math.sin(x * 0.021 - now * speed * 1.4 + phase * 2);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(1080, 1920); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      if (line) {
        ctx.beginPath();
        for (let x = 0; x <= 1080; x += 12) {
          const y = sY + amp * Math.sin(x * 0.0085 + now * speed + phase) + amp * 0.45 * Math.sin(x * 0.021 - now * speed * 1.4 + phase * 2);
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = line; ctx.lineWidth = 7 + glowK * 5; ctx.lineJoin = "round";
        ctx.shadowColor = "rgba(255,255,255,.9)"; ctx.shadowBlur = 10 + glowK * 34;
        ctx.stroke(); ctx.shadowBlur = 0; ctx.shadowColor = "rgba(255,255,255,0)";
      }
    }

    return {
      id: "v2", label: "2 · La ola que sube", html, css,
      onShow(root) {
        this.onHide();
        ctx = root.querySelector("canvas").getContext("2d");
        fx = FX(); dv = 0; splash = 0; lines = []; bubbles = []; readCols();
        el = {
          pts: root.querySelector(".pts"), ptsl: root.querySelector(".ptsl"), cap: root.querySelector(".cap"),
          bar: root.querySelector(".cap .bar b"), num: root.querySelector(".cap .num"),
          glow: root.querySelector(".glow"),
        };
        H = commonHooks(root, { grSize: 240, finSize: 190, lvW: 888, lvSize: 120 });
        let tStart = performance.now() / 1000;
        eng = engine({
          reset() {
            H.reset(); fx = FX(); dv = 0; splash = 0; lines = []; bubbles = []; readCols();
            el.cap.classList.remove("gone", "urgent"); el.pts.classList.remove("punch");
          },
          count: (n) => H.count(n),
          go: (st) => { H.go(st); splash = 40; },
          level: (i, st) => {
            H.level(i); splash = 48; restart(el.pts, "punch");
            lines.push({ y: Y(TH[i - 1]), t: 0 });
            const sY = Y(dv * 100);
            for (let k = 0; k < 90; k++) {
              spark(fx, Math.random() * 1080, sY, (Math.random() - .5) * 500, -350 - Math.random() * 900, .8 + Math.random() * .6, 3 + Math.random() * 8, .95, 1500);
            }
          },
          end: () => {
            H.end(); el.cap.classList.remove("urgent"); el.cap.classList.add("gone");
            burst(fx, 540, 1440, 90, 1100, 80); ring(fx, 540, 1440, 140, 1000, 16, .8, 1.2);
            restart(el.pts, "punch");
          },
          frame: (st, dt) => {
            const now = performance.now() / 1000 - tStart;
            // Al terminar, la ola se queda quieta a la altura del pico.
            dv += ((st.phase === "end" ? st.peak : st.vol) / 100 - dv) * Math.min(1, dt * (st.phase === "end" ? 3 : 9));
            splash *= Math.pow(0.04, dt);
            setText(el.pts, st.pts);
            // Puntos ocultos en la cuenta y bajo ¡GRITA! (no se montan con el overlay)
            const showPts = !(st.phase === "count" || (st.phase === "game" && st.g < 0.6)) ? "1" : "0";
            el.pts.style.opacity = showPts; el.ptsl.style.opacity = showPts;
            // Cronómetro: décimas de segundo + barra que se vacía
            el.bar.style.width = (st.left / T_GAME * 100).toFixed(2) + "%";
            setText(el.num, st.phase === "count" ? "5,0" : st.left.toFixed(1).replace(".", ","));
            el.cap.classList.toggle("urgent", st.phase === "game" && st.left <= 1.6);
            el.glow.style.opacity = Math.max(0, (dv - 0.6) * 2.2).toFixed(3);

            ctx.clearRect(0, 0, 1080, 1920);
            // Marcas de umbral en los bordes
            ctx.font = '400 34px "Tondu"'; ctx.textBaseline = "middle"; ctx.textAlign = "left";
            TH.forEach((s) => {
              const y = Y(s), on = st.peak >= s;
              ctx.strokeStyle = `rgba(255,255,255,${on ? 1 : .5})`; ctx.lineWidth = 6; ctx.lineCap = "round";
              ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(104, y); ctx.moveTo(976, y); ctx.lineTo(1040, y); ctx.stroke();
              ctx.fillStyle = `rgba(255,255,255,${on ? 1 : .55})`; ctx.fillText(String(s * MULT), 120, y + 3);
            });
            // Ola (dos capas) + espuma
            const sY = Y(dv * 100), amp = 10 + dv * 34 + splash, sp = 2 + dv * 5;
            glowK = Math.min(1, dv * dv + splash / 48);
            const wg = ctx.createLinearGradient(0, sY - 60, 0, sY + 420);
            wg.addColorStop(0, `rgba(255,255,255,${(0.26 + glowK * 0.16).toFixed(3)})`); wg.addColorStop(1, "rgba(255,255,255,.12)");
            // Ola trasera en verde claro de las ondas (da profundidad bajo la ola blanca)
            ctx.globalAlpha = .9; drawWave(now, sY - 26, amp * 0.8, sp * 0.8, 2.1, col.acc); ctx.globalAlpha = 1;
            drawWave(now, sY, amp, sp, 0, wg, "rgba(255,255,255,.95)");
            // Burbujas
            if (st.phase === "game" && Math.random() < 0.25 + dv * 1.4) {
              bubbles.push({ x: Math.random() * 1080, y: 1930, v: 120 + Math.random() * 380 * (0.5 + dv), r: 3 + Math.random() * 9 });
            }
            ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3;
            for (let i = bubbles.length - 1; i >= 0; i--) {
              const b = bubbles[i]; b.y -= b.v * dt; b.x += Math.sin(b.y * 0.02) * 0.6;
              if (b.y < sY + 10) { bubbles.splice(i, 1); continue; }
              ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
            }
            // Línea de pico máximo
            if (st.peak > 1) {
              const py = Y(st.peak);
              ctx.setLineDash([20, 16]); ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 5;
              ctx.beginPath(); ctx.moveTo(190, py); ctx.lineTo(900, py); ctx.stroke(); ctx.setLineDash([]);
              ctx.fillStyle = col.sup; ctx.beginPath(); ctx.roundRect(912, py - 30, 128, 60, 30); ctx.fill();
              ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 3; ctx.stroke();
              ctx.fillStyle = col.supT; ctx.textAlign = "center"; ctx.font = '400 38px "Tondu"';
              ctx.fillText(String(st.pts), 976, py + 4);
            }
            // Destello al cruzar un umbral
            for (let i = lines.length - 1; i >= 0; i--) {
              const l = lines[i]; l.t += dt;
              if (l.t > .7) { lines.splice(i, 1); continue; }
              const k = l.t / .7;
              ctx.strokeStyle = `rgba(255,255,255,${(1 - k).toFixed(3)})`; ctx.lineWidth = 14 * (1 - k) + 2;
              ctx.beginPath(); ctx.moveTo(0, l.y); ctx.lineTo(1080, l.y); ctx.stroke();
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

  /* ===================================================================
   * V3 · NÚCLEO DE SONIDO — la espora oficial late en el centro de un
   * ecualizador radial; anillo de pico, ondas expansivas y reloj
   * segmentado (un tramo por segundo).
   * =================================================================== */
  function makeV3() {
    const CX = 540, CY = 885, R0 = 200, RMAX = 378, NB = 72, EW = 340; // RMAX: tope de barras (no toca puntos ni reloj)
    // Reloj segmentado: 5 tramos de 72° con separación
    const TR = 150, TC = 180, GAP = 7;
    const segs = Array.from({ length: 5 }, (_, i) => {
      const a0 = -90 + i * 72 + GAP / 2, a1 = -90 + (i + 1) * 72 - GAP / 2;
      const [x0, y0] = polar(TC, TC, TR, a0), [x1, y1] = polar(TC, TC, TR, a1);
      const d = `M${fmt(x0)} ${fmt(y0)} A${TR} ${TR} 0 0 1 ${fmt(x1)} ${fmt(y1)}`;
      return `<path class="sg-e" d="${d}"/><path class="sg-b" d="${d}"/><path class="sg" data-i="${i}" d="${d}" pathLength="100"/>`;
    }).join("");
    let eng, fx, ctx, dv = 0, kick = 0, H, el = {}, lastSec = -1;

    const html = `
      <div class="cam">
        <canvas class="fxc" width="1080" height="1920"></canvas>
        <div class="dimmable">
          <div class="lvwrap" style="top:216px"><span class="t lvname">SUSURRO</span></div>
          <div class="ptsrow"><span class="t pts">0</span><span class="t u">Pts</span></div>
          <div class="core"><img src="assets/espora.svg" alt="" /></div>
        </div>
        <div class="timer">
          <svg viewBox="0 0 360 360" width="360" height="360">${segs}</svg>
          <div class="tnum t">5</div>
          <div class="tlab t">Seg</div>
        </div>
      </div>
      <div class="glow"></div>
      <div class="flash"></div>
      ${overlays}`;

    const P = ".v-juego-v3";
    const css = commonCSS("v3") + `
${P} .lvname { font-size: 120px; }
${P} .ptsrow { position: absolute; left: 0; right: 0; top: 360px; display: flex; justify-content: center; align-items: baseline; gap: 18px; }
${P} .ptsrow .pts { font-size: 140px; text-shadow: 0 8px 0 rgba(0,92,98,.25); }
${P} .ptsrow .u { font-size: 40px; letter-spacing: .2em; opacity: .9; }
${P} .core { position: absolute; left: ${CX - EW / 2}px; top: ${CY - EW * 0.395 / 2}px; width: ${EW}px; height: ${EW * 0.395}px; will-change: transform; }
${P} .core img { width: ${EW}px; height: ${EW * 0.395}px; display: block; filter: drop-shadow(0 8px 0 rgba(0,92,98,.25)); }
${P} .timer { position: absolute; left: 360px; top: 1300px; width: 360px; height: 360px; transition: opacity .25s, transform .25s; }
${P} .timer svg { position: absolute; inset: 0; overflow: visible; }
${P} .timer path { fill: none; stroke-width: 30; stroke-linecap: round; }
${P} .timer .sg-e { stroke: rgba(255,255,255,.6); stroke-width: 36; }
${P} .timer .sg-b { stroke: var(--acento, #1FA4A8); }
${P} .timer .sg { stroke: #fff; stroke-dasharray: 100 100; transition: opacity .12s; filter: drop-shadow(0 0 12px rgba(255,255,255,.6)); }
${P} .timer .tnum { position: absolute; left: 0; right: 0; top: 84px; text-align: center; font-size: 160px; }
${P} .timer .tlab { position: absolute; left: 0; right: 0; top: 236px; text-align: center; font-size: 32px; letter-spacing: .2em; padding-left: .2em; opacity: .9; }
${P} .cd { top: 675px; } ${P} .cd span { font-size: 460px; }
${P} .gr { top: 785px; }
${P} .fin { top: 1385px; }`;

    return {
      id: "v3", label: "3 · Núcleo de sonido", html, css,
      onShow(root) {
        this.onHide();
        ctx = root.querySelector("canvas").getContext("2d");
        fx = FX(); dv = 0; kick = 0; lastSec = -1;
        el = {
          pts: root.querySelector(".ptsrow"), ptsN: root.querySelector(".ptsrow .pts"), core: root.querySelector(".core"),
          timer: root.querySelector(".timer"), sg: [...root.querySelectorAll(".timer .sg")], tnum: root.querySelector(".tnum"),
          glow: root.querySelector(".glow"),
        };
        H = commonHooks(root, { grSize: 240, finSize: 190, lvW: 888, lvSize: 120 });
        let ringAcc = 0, spin = 0;
        eng = engine({
          reset() {
            H.reset(); fx = FX(); dv = 0; kick = 0; lastSec = -1;
            el.timer.classList.remove("gone", "urgent"); el.pts.classList.remove("punch");
          },
          count: (n) => H.count(n),
          go: (st) => { H.go(st); kick = .25; ring(fx, CX, CY, 150, 1000, 14, .8, 1); },
          level: (i) => {
            H.level(i); kick = .4; restart(el.pts, "punch");
            for (let k = 0; k < 3; k++) ring(fx, CX, CY, 180 + k * 50, 1000 + k * 300, 20 - k * 5, .9, 1.2);
            burst(fx, CX, CY, 110, 1300, 200);
          },
          end: () => {
            H.end(); el.timer.classList.remove("urgent"); el.timer.classList.add("gone"); kick = .45;
            ring(fx, CX, 1480, 120, 1000, 16, .8, 1.2); burst(fx, CX, 1480, 80, 1000, 60); restart(el.pts, "punch");
            for (let k = 0; k < 3; k++) ring(fx, CX, CY, 200 + k * 50, 1100 + k * 300, 18 - k * 4, .85, 1.2);
            burst(fx, CX, CY, 120, 1400, 220);
          },
          frame: (st, dt) => {
            const now = performance.now() / 1000;
            dv += (st.vol / 100 - dv) * Math.min(1, dt * (st.phase === "end" ? 2.5 : 14));
            kick *= Math.pow(0.02, dt);
            spin += dt * (0.2 + dv * 1.4);
            setText(el.ptsN, st.pts);
            // Espora: escala uniforme + temblor con el volumen
            const sc = 1 + dv * 0.2 + kick * 0.8, j = dv > 0.7 ? (dv - 0.7) * 26 : 0;
            const rr = Math.min(300, (EW / 2) * sc + 18); // las barras nacen fuera de la espora, aunque lata
            el.core.style.transform = `translate(${((Math.random() - .5) * j).toFixed(1)}px, ${((Math.random() - .5) * j).toFixed(1)}px) scale(${sc.toFixed(3)})`;
            // Reloj segmentado
            const used = T_GAME - st.left;
            el.sg.forEach((p, i) => {
              const f = st.phase === "count" ? 1 : Math.min(1, Math.max(0, (i + 1) - used)); // fracción que queda del tramo i
              // Se vacía desde el inicio del tramo: lo que queda siempre es continuo hasta las 12
              p.style.strokeDashoffset = (-100 * (1 - f)).toFixed(1);
              p.style.opacity = f > 0.015 ? 1 : 0; // sin punto suelto del remate redondo
            });
            const sec = st.phase === "count" ? 5 : Math.max(0, Math.ceil(st.left - 1e-6));
            if (sec !== lastSec) { lastSec = sec; setText(el.tnum, sec); if (st.phase === "game") restart(el.tnum, "punch"); }
            el.timer.classList.toggle("urgent", st.phase === "game" && st.left <= 2);
            el.glow.style.opacity = Math.max(0, (dv - 0.55) * 2).toFixed(3);

            ctx.clearRect(0, 0, 1080, 1920);
            // Halo
            const g = ctx.createRadialGradient(CX, CY, 40, CX, CY, 360 + dv * 120);
            g.addColorStop(0, `rgba(255,255,255,${(0.10 + dv * 0.35 + kick * .5).toFixed(3)})`); g.addColorStop(1, "rgba(255,255,255,0)");
            ctx.fillStyle = g; ctx.fillRect(CX - 500, CY - 500, 1000, 1000);
            // Ondas
            if (st.phase === "game") {
              ringAcc += dt * (0.8 + dv * dv * 10);
              while (ringAcc > 1) { ringAcc -= 1; ring(fx, CX, CY, R0 + 20, 380 + dv * 800, 4 + dv * 10, .15 + dv * .45, 1.7); }
            }
            // Ecualizador radial
            ctx.lineCap = "round"; ctx.lineWidth = 12;
            for (let i = 0; i < NB; i++) {
              const a = (i / NB) * Math.PI * 2 - Math.PI / 2 + spin * 0.15;
              const n = Math.abs(Math.sin(now * 7.3 + i * 0.9) * Math.cos(now * 3.1 - i * 0.37)) * 0.65 + 0.35 * Math.abs(Math.sin(i * 2.3 + now * 11));
              // Largo proporcional al espacio libre: nunca pasa de RMAX y conserva el contraste entre barras
              const L = 8 + Math.max(0, RMAX - rr - 8) * Math.min(1, dv * (0.3 + 0.75 * n) + kick * 0.9);
              ctx.strokeStyle = `rgba(255,255,255,${(0.45 + 0.55 * Math.min(1, dv + kick)).toFixed(3)})`;
              const c = Math.cos(a), s = Math.sin(a);
              ctx.beginPath(); ctx.moveTo(CX + c * rr, CY + s * rr); ctx.lineTo(CX + c * (rr + L), CY + s * (rr + L)); ctx.stroke();
            }
            // Anillo interior giratorio
            ctx.setLineDash([6, 18]); ctx.lineWidth = 4; ctx.strokeStyle = "rgba(255,255,255,.55)";
            ctx.beginPath(); ctx.arc(CX, CY, rr - 16, spin, spin + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
            // Anillo de pico máximo
            if (st.peak > 1) {
              const pr = Math.min(RMAX + 6, R0 + 14 + st.peak / 100 * 170);
              ctx.setLineDash([22, 14]); ctx.lineWidth = 6; ctx.strokeStyle = "rgba(222,221,220,.95)";
              ctx.beginPath(); ctx.arc(CX, CY, pr, -spin * 0.5, -spin * 0.5 + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
            }
            // Partículas que salen disparadas con el volumen
            if (st.phase === "game") {
              const n = Math.floor(dv * dv * 6 + Math.random());
              for (let k = 0; k < n; k++) {
                const a = Math.random() * Math.PI * 2, s = 300 + Math.random() * 900 * dv, r = R0 + 40;
                spark(fx, CX + Math.cos(a) * r, CY + Math.sin(a) * r, Math.cos(a) * s, Math.sin(a) * s, .5 + Math.random() * .6, 2 + Math.random() * 6 * dv, .9);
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

  registerVariants("juego", [makeV1(), makeV2(), makeV3()]);
})();
