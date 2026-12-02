/* eslint-disable */
// @ts-nocheck
/*
 * COPIA LITERAL del mockup aprobado (docs/mockups/parts/inicio.js · variante «Récord a vencer»).
 * Mismo HTML, CSS y animación; solo cambian las rutas de imágenes (/brand/)
 * y la fuente de los datos (la píldora del récord se retiró a pedido del cliente).
 * Si cambias el mockup, vuelve a copiarlo aquí.
 */
export function crearInicioRecord() {
  const LOGO = "/brand/noraver-garganta-blanco.svg";
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const backOut = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

  /* Bucle de animación con tiempo en segundos desde onShow; devuelve la función para pararlo. */
  function runner(fn) {
    let raf = 0, to = 0, alive = true, t0 = null, last = 0;
    const tick = () => {
      if (!alive) return;
      cancelAnimationFrame(raf); clearTimeout(to);
      const now = performance.now();
      if (t0 === null) t0 = now;
      const t = (now - t0) / 1000;
      const dt = clamp(t - last, 0, 0.05); last = t;
      fn(t, dt);
      raf = requestAnimationFrame(tick);
      to = setTimeout(tick, 48); // respaldo si no hay rAF (pestaña en captura sin pintar)
    };
    tick();
    return () => { alive = false; cancelAnimationFrame(raf); clearTimeout(to); };
  }

  /* Sistema de proporciones común a las tres variantes (retícula de 8, márgenes 96):
   * logo 600 · héroe 168/136 · Neo Sans 40 · botón 132 de alto con Tondu 46. */
  const LOGO_W = 600, LOGO_TOP = 240;

  /* Botón principal con halo que "llama" al toque (sin deformar: escala uniforme + opacidad).
   * Siempre blanco, igual que el botón principal de las demás pantallas (la acción principal no cambia con el selector). */
  const ctaCss = (p, top) => { const k = p.replace(/[^a-z0-9]+/gi, "-"); return `
    ${p} .cta { top: ${top}px; z-index: 6; height: 132px; padding: 0 76px; font-size: 46px; letter-spacing: .04em; background: #fff; color: var(--teal); border: 0; box-shadow: 0 10px 0 var(--sombra); animation: ${k}-cta 2.4s ease-in-out infinite; }
    ${p} .cta::before, ${p} .cta::after { content: ""; position: absolute; inset: -3px; border-radius: 999px; border: 4px solid #fff; opacity: 0; pointer-events: none; animation: ${k}-halo 2.4s cubic-bezier(.2,.7,.3,1) infinite; }
    ${p} .cta::after { animation-delay: 1.2s; }
    @keyframes ${k}-cta { 0%,100% { transform: translateX(-50%) scale(1); } 50% { transform: translateX(-50%) scale(1.03); } }
    @keyframes ${k}-halo { 0% { opacity: .6; transform: scale(1); } 100% { opacity: 0; transform: scale(1.1); } }
  `; };

  /* Bloque común: logo + título héroe. El bloque «SI PUEDES» usa la superficie clara del selector. */
  const logoCss = (p) => `
    ${p} .logo { position: absolute; left: 50%; top: ${LOGO_TOP}px; width: ${LOGO_W}px; transform: translateX(-50%); z-index: 4; }
  `;
  const titleCss = (p, top, s1, s2) => `
    ${p} .title { position: absolute; left: 0; right: 0; top: ${top}px; margin: 0; text-align: center; z-index: 4; }
    ${p} .t1 { font-size: ${s1}px; line-height: .92; display: inline-block; will-change: transform; }
    ${p} .t2 { margin-top: 24px; }
    ${p} .blk { display: inline-block; font-size: ${s2}px; line-height: .92; color: var(--superficie-texto); background: var(--superficie); padding: .07em .18em .02em; border-radius: .14em; box-shadow: inset 0 0 0 3px rgba(255,255,255,.55), 0 12px 0 rgba(0,92,98,.25); will-change: transform; }
  `;
  const subCss = (p, top) => `
    ${p} .sub { position: absolute; left: 96px; right: 96px; top: ${top}px; margin: 0; text-align: center; font-size: 40px; line-height: 1.3; z-index: 4; }
  `;

  const V2 = (() => {
    const P = "#s-inicio .v-inicio-v2"; // el #id gana a los estilos base de la pantalla
    let stop = null;
    const LEVELS = [[196, "¡LEGENDARIO!"], [184, "¡MEGAGRITO!"], [150, "GRITO FUERTE"], [100, "VOZ"], [0, "SUSURRO"]];
    const levelOf = (v) => LEVELS.find((l) => v >= l[0])[1];
    /* Retícula vertical (múltiplos de 8): tQ+récord 60–152 · logo 240–478 · título 568–896
     * · arco (centro 1312) 1000–1320 · subtítulo 1392–1496 · botón 1584–1716. */
    const CY = 1312;
    return {
      id: "v2",
      label: "1 · Récord a vencer",
      html: `
        <canvas class="fx" width="1080" height="1920"></canvas>
        <img class="logo" src="${LOGO}" alt="Noraver Garganta" />
        <h2 class="title tondu"><div class="t1">GRITA</div><div class="t2"><span class="blk">SI PUEDES</span></div></h2>
        <div class="read"><div class="num tondu">0</div><div class="lv tondu">SUSURRO</div></div>
        <p class="sub neo">Mide la potencia de tu voz.<br />¿Llegarás a legendario?</p>
        <button class="cta">TOCA PARA COMENZAR</button>`,
      css: `
        ${P} .fx { position: absolute; inset: 0; width: 1080px; height: 1920px; z-index: 1; pointer-events: none; }
        /* Píldora del récord: misma altura y línea que el tQ (top 60, alto 92), en verde claro */
        ${P} .rec-retirada { position: absolute; right: 64px; top: 60px; height: 92px; box-sizing: border-box; z-index: 5; display: flex; align-items: center; gap: 18px; padding: 4px 36px 0 30px; border-radius: 999px; border: 3px solid rgba(255,255,255,.55); background: var(--acento); box-shadow: 0 8px 0 rgba(0,92,98,.22); }
        ${P} .rec-retirada i { width: 16px; height: 16px; border-radius: 50%; background: #fff; flex: none; margin-top: -4px; box-shadow: 0 0 0 5px rgba(255,255,255,.22); animation: v-inicio-v2-blink 1.2s ease-in-out infinite; }
        @keyframes v-inicio-v2-blink { 0%,100% { opacity: 1; } 50% { opacity: .3; } }
        ${P} .rec-retirada small { display: block; font-size: 28px; letter-spacing: .2em; opacity: .85; line-height: 1; }
        ${P} .rec-retirada b { display: block; font-weight: 400; font-size: 34px; line-height: 1; margin-top: 6px; letter-spacing: .04em; }
        ${P} .rec-retirada.hot { animation: v-inicio-v2-hot .5s ease-in-out infinite alternate; }
        @keyframes v-inicio-v2-hot { from { box-shadow: 0 8px 0 rgba(0,92,98,.22), 0 0 0 0 rgba(255,255,255,0); } to { box-shadow: 0 8px 0 rgba(0,92,98,.22), 0 0 0 12px rgba(255,255,255,.25); } }
        ${logoCss(P)}
        ${titleCss(P, 568, 168, 136)}
        /* Lectura dentro del arco: número + chip de nivel en verde claro sobre la línea base */
        ${P} .read { position: absolute; left: 96px; right: 96px; top: ${CY - 192}px; z-index: 4; text-align: center; }
        ${P} .num { font-size: 144px; line-height: .9; font-variant-numeric: tabular-nums; }
        ${P} .lv { display: inline-block; margin-top: 16px; font-size: 30px; letter-spacing: .14em; white-space: nowrap; line-height: 1; padding: 12px 28px 7px; border-radius: 999px; background: var(--acento); border: 3px solid rgba(255,255,255,.55); box-shadow: 0 6px 0 rgba(0,92,98,.2); }
        ${P} .lv.pop { animation: v-inicio-v2-pop .45s cubic-bezier(.2,1.6,.4,1); }
        @keyframes v-inicio-v2-pop { 0% { transform: scale(1.25); opacity: .3; } 100% { transform: scale(1); opacity: 1; } }
        ${subCss(P, 1392)}
        ${ctaCss(P, 1600)}
      `,
      onShow(root) {
        if (stop) stop();
        const cv = root.querySelector(".fx"), ctx = cv.getContext("2d");
        const lvEl = root.querySelector(".lv"), numEl = root.querySelector(".num"), t1 = root.querySelector(".t1"), recEl = root.querySelector(".rec") || document.createElement("div"); // píldora del récord retirada a pedido del cliente
        const CX = 540, N = 40, REC = 196;
        const ACENTO = getComputedStyle(document.documentElement).getPropertyValue("--acento").trim() || "#1FA4A8";
        const ATT = [118, 163, 189, 147, 193];
        const parts = [];
        let curLv = "", curNum = -1, peak = 0, peakT = 0, lastV = 0;
        const ang = (v) => Math.PI + Math.PI * (v / 200);

        const valueAt = (t) => {
          const PER = 4.8, p = t % PER, target = ATT[Math.floor(t / PER) % ATT.length];
          if (p < 0.35) return 0;
          if (p < 2.5) { const x = seg(p, 0.35, 2.5); return clamp(target * easeOut(x) + 7 * Math.sin(p * 17) * Math.sin(x * Math.PI), 0, 200); }
          if (p < 3.8) return target + 1.2 * Math.sin(p * 21);
          return target * (1 - easeInOut(seg(p, 3.8, 4.6)));
        };

        stop = runner((t, dt) => {
          const v = valueAt(t);
          if (v >= peak) { peak = v; peakT = t; } else if (t - peakT > 0.9) peak = Math.max(v, peak - 160 * dt);
          ctx.clearRect(0, 0, 1080, 1920);

          // Resplandor detrás del arco
          const g = ctx.createRadialGradient(CX, CY, 0, CX, CY, 440);
          g.addColorStop(0, `rgba(255,255,255,${0.04 + 0.18 * (v / 200)})`);
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g; ctx.fillRect(0, CY - 440, 1080, 880);

          // Barras radiales del medidor
          ctx.lineCap = "round";
          for (let i = 0; i < N; i++) {
            const f = (i + 0.5) / N, a = ang(f * 200);
            const r0 = 232, r1 = 284 + 28 * f;
            const lit = f * 200 <= v, isPeak = Math.abs(f * 200 - peak) < 200 / N / 1.6 && peak > 4;
            const bar = (w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(CX + r0 * Math.cos(a), CY + r0 * Math.sin(a)); ctx.lineTo(CX + r1 * Math.cos(a), CY + r1 * Math.sin(a)); ctx.stroke(); };
            if (lit || isPeak) {
              ctx.shadowColor = "rgba(255,255,255,.7)"; ctx.shadowBlur = lit ? 12 : 0;
              bar(13, "#fff");
            } else {
              // Barra en reposo: verde claro de las ondas con filete blanco (se lee sobre el teal y sobre las ondas)
              ctx.shadowBlur = 0;
              bar(13, "rgba(255,255,255,.4)"); bar(8, ACENTO);
            }
          }
          ctx.shadowBlur = 0;

          // Marca del récord (196)
          const ar = ang(REC), near = clamp((v - 170) / 26);
          ctx.strokeStyle = `rgba(255,255,255,${0.75 + 0.25 * Math.sin(t * 6) * near})`;
          // (marca fuera del arco: no se monta sobre las barras)
          ctx.lineWidth = 6; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(CX + 326 * Math.cos(ar), CY + 326 * Math.sin(ar)); ctx.lineTo(CX + 350 * Math.cos(ar), CY + 350 * Math.sin(ar)); ctx.stroke();
          const mx = CX + 364 * Math.cos(ar), my = CY + 364 * Math.sin(ar);
          ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(mx, my, 8 + 4 * near * Math.abs(Math.sin(t * 6)), 0, Math.PI * 2); ctx.fill();
          if (near > 0.3) { ctx.globalAlpha = 0.5 * near * (1 - ((t * 1.6) % 1)); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(mx, my, 12 + 32 * ((t * 1.6) % 1), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
          ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
          ctx.font = '400 30px "Tondu"'; ctx.fillText("196", mx, my - 22);

          // Chispas al subir
          if (v > lastV + 0.4) {
            const a = ang(v);
            for (let k = 0; k < 2; k++) parts.push({ x: CX + 300 * Math.cos(a), y: CY + 300 * Math.sin(a), vx: Math.cos(a) * (90 + Math.random() * 160) + (Math.random() - 0.5) * 80, vy: Math.sin(a) * (90 + Math.random() * 160) + (Math.random() - 0.5) * 80, r: 2 + Math.random() * 4, l: 0.9 });
          }
          lastV = v;
          for (let i = parts.length - 1; i >= 0; i--) {
            const q = parts[i]; q.l -= dt; if (q.l <= 0) { parts.splice(i, 1); continue; }
            q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.97; q.vy *= 0.97;
            ctx.globalAlpha = clamp(q.l / 0.9) * 0.9;
            ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;

          // Lectura central
          const p = t % 4.8, tgt = ATT[Math.floor(t / 4.8) % ATT.length];
          const close = tgt >= 185 && p > 2.5 && p < 3.8;
          recEl.classList.toggle("hot", close);
          const hold = p > 2.5 && p < 3.8;
          const n = hold ? tgt : Math.round(v), lv = close ? `¡A ${REC - tgt} DEL RÉCORD!` : levelOf(n);
          if (n !== curNum) { numEl.textContent = n; curNum = n; }
          if (lv !== curLv) { lvEl.textContent = lv; lvEl.classList.remove("pop"); void lvEl.offsetWidth; lvEl.classList.add("pop"); curLv = lv; }
          t1.style.transform = `scale(${1 + 0.05 * Math.pow(v / 200, 3)})`;
        });
      },
      onHide() { if (stop) stop(); stop = null; },
    };
  })();
  return V2;
}
