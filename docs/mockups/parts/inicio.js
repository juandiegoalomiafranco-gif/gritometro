/* Variantes de la pantalla de inicio (atracción en loop del tótem).
 * Orden: 1 · Récord a vencer (elegida, por defecto) · 2 · Ondas vivas · 3 · Cometa cinético.
 * Conservan: logo Noraver Garganta (600 px), «GRITA» + «SI PUEDES» (bloque blanco, letra teal),
 * «Mide la potencia de tu voz. ¿Llegarás a legendario?» y el botón «TOCA PARA COMENZAR».
 * Solo colores de marca (teal, onda, gris Noraver, blanco) y sombras teal. Nada de negro. */
(function () {
  const LOGO = "assets/noraver-garganta-blanco.svg";
  const ESP = "assets/espora.svg";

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

  /* =====================================================================
   * V1 · ONDAS VIVAS — el tótem "escucha": espectro de voz vivo + ondas de sonar.
   * ===================================================================== */
  const V1 = (() => {
    const P = "#s-inicio .v-inicio-v1"; // el #id gana a los estilos base de la pantalla
    let stop = null;
    return {
      id: "v1",
      label: "2 · Ondas vivas",
      html: `
        <canvas class="rg" width="1080" height="1920"></canvas>
        <canvas class="fx" width="1080" height="1920"></canvas>
        <div class="chip tondu"><i></i>ESCUCHANDO</div>
        <img class="logo" src="${LOGO}" alt="Noraver Garganta" />
        <h2 class="title tondu"><div class="t1">GRITA</div><div class="t2"><span class="blk">SI PUEDES</span></div></h2>
        <p class="sub neo">Mide la potencia de tu voz.<br />¿Llegarás a legendario?</p>
        <button class="cta">TOCA PARA COMENZAR</button>`,
      css: `
        ${P} .fx, ${P} .rg { position: absolute; inset: 0; width: 1080px; height: 1920px; z-index: 1; pointer-events: none; }
        /* Las ondas viven solo en la franja del espectro: no cruzan logo, subtítulo ni botón */
        ${P} .rg { -webkit-mask-image: linear-gradient(to bottom, transparent 1024px, #fff 1094px, #fff 1254px, transparent 1314px); mask-image: linear-gradient(to bottom, transparent 1024px, #fff 1094px, #fff 1254px, transparent 1314px); }
        ${P} .chip { position: absolute; right: 64px; top: 74px; z-index: 5; display: flex; align-items: center; gap: 16px; font-size: 30px; letter-spacing: .16em; padding: 16px 30px 12px 26px; border: 4px solid rgba(255,255,255,.9); border-radius: 999px; background: rgba(0,153,162,.55); }
        ${P} .chip i { width: 18px; height: 18px; border-radius: 50%; background: #fff; margin-top: -4px; animation: v-inicio-v1-blink 1.2s ease-in-out infinite; }
        @keyframes v-inicio-v1-blink { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .25; transform: scale(.7); } }
        ${logoCss(P)}
        ${P} .logo { filter: drop-shadow(0 8px 20px rgba(0,92,98,.25)); }
        ${titleCss(P, 568, 168, 136)}
        ${subCss(P, 1384)}
        ${ctaCss(P, 1600)}
      `,
      onShow(root) {
        if (stop) stop();
        const cv = root.querySelector(".fx"), ctx = cv.getContext("2d");
        const rctx = root.querySelector(".rg").getContext("2d");
        const t1 = root.querySelector(".t1"), blk = root.querySelector(".blk");
        const N = 41, BW = 12, GAP = 10, CY = 1176, X0 = 540 - (N * (BW + GAP) - GAP) / 2;
        const hs = new Array(N).fill(10), caps = new Array(N).fill(10), capT = new Array(N).fill(0);
        const rings = [], sparks = []; let lastRing = -10;

        // Volumen simulado: respiración suave + un "grito" cada 4,2 s.
        const vol = (t) => {
          const PER = 4.2, p = t % PER, k = Math.floor(t / PER);
          const peak = [0.96, 0.82, 1, 0.9][k % 4];
          let env = 0;
          if (p > 0.6 && p < 2.8) {
            env = peak * easeOut(seg(p, 0.6, 0.9)) * (1 - seg(p, 2.1, 2.8)) * (0.86 + 0.14 * Math.sin(p * 23) * Math.sin(p * 7.1));
          }
          const idle = 0.11 + 0.05 * Math.sin(t * 2.3) + 0.03 * Math.sin(t * 7.7);
          return Math.max(idle, env);
        };

        stop = runner((t, dt) => {
          const v = vol(t), vv = clamp((v - 0.2) / 0.8);
          ctx.clearRect(0, 0, 1080, 1920);
          rctx.clearRect(0, 0, 1080, 1920);

          // Resplandor central que respira con la voz
          const g = ctx.createRadialGradient(540, CY, 0, 540, CY, 560);
          g.addColorStop(0, `rgba(255,255,255,${0.05 + 0.2 * vv})`);
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g; ctx.fillRect(0, CY - 600, 1080, 1200);

          // Ondas concéntricas (sonar): más seguidas y fuertes cuando "gritan"
          const every = vv > 0.45 ? 0.34 : 1.3;
          if (t - lastRing > every) { rings.push({ b: t, s: vv > 0.45 ? 0.32 + 0.3 * vv : 0.2 }); lastRing = t; }
          for (let i = rings.length - 1; i >= 0; i--) {
            const k = (t - rings[i].b) / 2.6;
            if (k >= 1) { rings.splice(i, 1); continue; }
            rctx.beginPath();
            rctx.arc(540, CY, 150 + 600 * easeOut(k), 0, Math.PI * 2);
            rctx.strokeStyle = `rgba(255,255,255,${(rings[i].s + 0.15) * Math.pow(1 - k, 1.8)})`;
            rctx.lineWidth = 3 + 8 * (1 - k);
            rctx.stroke();
          }

          // Espectro de voz simétrico con picos retenidos (estilo consola de estudio)
          ctx.fillStyle = "#fff";
          for (let i = 0; i < N; i++) {
            const c = (i - (N - 1) / 2) / ((N - 1) / 2);
            const bell = Math.exp(-c * c * 2.2);
            const n = 0.5 + 0.5 * Math.abs(Math.sin(t * 8.3 + i * 0.9) * Math.cos(t * 5.1 - i * 1.7));
            const target = 12 + 218 * v * (0.25 + 0.75 * bell) * (0.45 + 0.55 * n);
            hs[i] = lerp(hs[i], target, 0.35);
            const h = hs[i], x = X0 + i * (BW + GAP);
            if (h >= caps[i]) { caps[i] = h; capT[i] = t; } else if (t - capT[i] > 0.35) caps[i] = Math.max(h, caps[i] - 480 * dt);
            ctx.globalAlpha = 0.55 + 0.45 * bell;
            ctx.beginPath(); ctx.roundRect(x, CY - h / 2, BW, h, BW / 2); ctx.fill();
            if (caps[i] > h + 6) {
              ctx.globalAlpha = 0.85;
              ctx.beginPath(); ctx.roundRect(x, CY - caps[i] / 2 - 14, BW, 7, 3.5); ctx.fill();
              ctx.beginPath(); ctx.roundRect(x, CY + caps[i] / 2 + 7, BW, 7, 3.5); ctx.fill();
            }
            // Chispas que salen de las barras centrales cuando la voz explota
            if (vv > 0.55 && bell > 0.35 && Math.random() < 0.12 * vv) {
              sparks.push({ x: x + BW / 2, y: CY - h / 2 - 10, vx: (Math.random() - 0.5) * 140 + c * 260, vy: -(220 + Math.random() * 320), r: 2 + Math.random() * 4, l: 0.7 + Math.random() * 0.4 });
            }
          }
          for (let i = sparks.length - 1; i >= 0; i--) {
            const s = sparks[i]; s.l -= dt; if (s.l <= 0) { sparks.splice(i, 1); continue; }
            s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.95; s.vy *= 0.95;
            ctx.globalAlpha = clamp(s.l / 0.8) * 0.9;
            ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;

          // El título "grita" con la voz: pulso uniforme + vibración
          const jit = vv > 0.5 ? (vv - 0.5) * 2 : 0;
          const jx = Math.sin(t * 61) * 4 * jit, jy = Math.cos(t * 47) * 3 * jit;
          t1.style.transform = `translate(${jx}px, ${jy}px) scale(${1 + 0.08 * vv})`;
          blk.style.transform = `translate(${-jx * 0.6}px, ${jy * 0.6}px) scale(${1 + 0.035 * vv})`;
        });
      },
      onHide() { if (stop) stop(); stop = null; },
    };
  })();

  /* =====================================================================
   * V2 · RÉCORD A VENCER — medidor en arco que simula intentos y marca el récord del día.
   * ===================================================================== */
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
        ${P} .rec { position: absolute; right: 64px; top: 60px; height: 92px; box-sizing: border-box; z-index: 5; display: flex; align-items: center; gap: 18px; padding: 4px 36px 0 30px; border-radius: 999px; border: 3px solid rgba(255,255,255,.55); background: var(--acento); box-shadow: 0 8px 0 rgba(0,92,98,.22); }
        ${P} .rec i { width: 16px; height: 16px; border-radius: 50%; background: #fff; flex: none; margin-top: -4px; box-shadow: 0 0 0 5px rgba(255,255,255,.22); animation: v-inicio-v2-blink 1.2s ease-in-out infinite; }
        @keyframes v-inicio-v2-blink { 0%,100% { opacity: 1; } 50% { opacity: .3; } }
        ${P} .rec small { display: block; font-size: 28px; letter-spacing: .2em; opacity: .85; line-height: 1; }
        ${P} .rec b { display: block; font-weight: 400; font-size: 34px; line-height: 1; margin-top: 6px; letter-spacing: .04em; }
        ${P} .rec.hot { animation: v-inicio-v2-hot .5s ease-in-out infinite alternate; }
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

  /* =====================================================================
   * V3 · COMETA CINÉTICO — la espora cruza como un grito y el título entra de golpe (loop 8 s).
   * ===================================================================== */
  const V3 = (() => {
    const P = "#s-inicio .v-inicio-v3"; // el #id gana a los estilos base de la pantalla
    let stop = null;
    const tapeItems = ["SUSURRO", "VOZ", "GRITO FUERTE", "¡MEGAGRITO!", "¡LEGENDARIO!"];
    const tapeHtml = (tapeItems.map((w) => `<span>${w}</span><i></i>`).join("")).repeat(2);
    return {
      id: "v3",
      label: "3 · Cometa cinético",
      html: `
        <canvas class="fx" width="1080" height="1920"></canvas>
        <canvas class="rg" width="1080" height="1920"></canvas>
        <div class="band"></div>
        <div class="tape tondu"><div class="track">${tapeHtml}${tapeHtml}</div></div>
        <img class="logo" src="${LOGO}" alt="Noraver Garganta" />
        <img class="comet" src="${ESP}" alt="" />
        <h2 class="title tondu"><div class="t1">GRITA</div><div class="t2"><span class="blk">SI PUEDES</span></div></h2>
        <p class="sub neo">Mide la potencia de tu voz.<br />¿Llegarás a legendario?</p>
        <button class="cta">TOCA PARA COMENZAR</button>`,
      css: `
        ${P} { overflow: hidden; }
        ${P} .fx, ${P} .rg { position: absolute; inset: 0; width: 1080px; height: 1920px; z-index: 2; pointer-events: none; }
        /* Partículas y ondas nunca pasan por el logo; las ondas tampoco por subtítulo ni botón */
        ${P} .fx { -webkit-mask-image: linear-gradient(to bottom, transparent 520px, #fff 620px); mask-image: linear-gradient(to bottom, transparent 520px, #fff 620px); }
        ${P} .rg { -webkit-mask-image: linear-gradient(to bottom, transparent 560px, #fff 650px, #fff 1110px, transparent 1190px); mask-image: linear-gradient(to bottom, transparent 560px, #fff 650px, #fff 1110px, transparent 1190px); }
        ${logoCss(P)}
        ${P} .comet { position: absolute; left: 0; top: 0; width: 440px; z-index: 3; opacity: 0; will-change: transform, opacity; }
        ${titleCss(P, 568, 168, 136)}
        ${P} .band { position: absolute; left: -200px; width: 1480px; top: 1104px; height: 96px; background: rgba(255,255,255,.16); transform: rotate(3.2deg); z-index: 1; }
        ${P} .tape { position: absolute; left: -200px; width: 1480px; top: 1096px; height: 104px; background: var(--superficie); color: var(--superficie-texto); transform: rotate(-3.6deg); z-index: 3; overflow: hidden; display: flex; align-items: center; box-shadow: 0 14px 0 rgba(0,92,98,.22); }
        ${P} .track { display: flex; align-items: center; white-space: nowrap; padding-top: 8px; will-change: transform; }
        ${P} .track span { font-size: 44px; letter-spacing: .04em; padding: 0 30px; }
        ${P} .track i { width: 16px; height: 16px; border-radius: 50%; background: var(--superficie-texto); opacity: .5; flex: none; margin-top: -8px; }
        ${subCss(P, 1384)}
        ${ctaCss(P, 1600)}
      `,
      onShow(root) {
        if (stop) stop();
        const cv = root.querySelector(".fx"), ctx = cv.getContext("2d");
        const rctx = root.querySelector(".rg").getContext("2d");
        const q = (s) => root.querySelector(s);
        const logo = q(".logo"), comet = q(".comet"), title = q(".title"), t1 = q(".t1"), blk = q(".blk");
        const sub = q(".sub"), cta = q(".cta"), tape = q(".tape"), band = q(".band"), track = q(".track");
        const L = 8, TC = { x: 540, y: 850 };
        const CW = 440, CH = CW * 395 / 1000;
        // Trayecto siempre dentro del escenario (la espora nunca queda recortada por el borde)
        // y por la franja libre sobre el botón (subtítulo aún oculto): no tapa título, cinta ni botón.
        const A = { x: 40, y: 1392 }, B = { x: 590, y: 1330 };
        const parts = [], rings = [];
        const dots = Array.from({ length: 28 }, (_, i) => ({ x: (i * 397) % 1080, y: (i * 683) % 1920, r: 2 + (i % 4), s: 18 + (i % 5) * 9, a: 0.1 + (i % 3) * 0.08, ph: i }));
        const fired = new Set();
        let shake = 0, trackW = 0, curLoop = 0;

        const burst = (x, y, n, sp) => {
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, s = sp * (0.4 + Math.random() * 0.8);
            parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 2 + Math.random() * 5, l: 0.7 + Math.random() * 0.7, m: 1.4 });
          }
        };
        const once = (key, fn) => { if (!fired.has(key)) { fired.add(key); fn(); } };

        stop = runner((t, dt) => {
          const lt = t % L, loop = Math.floor(t / L), first = loop === 0;
          if (loop !== curLoop) { fired.clear(); curLoop = loop; }

          // Logo, cinta y botón: entran una vez y se quedan
          const lgIn = first ? easeOut(seg(t, 0, 0.7)) : 1;
          logo.style.opacity = lgIn; logo.style.filter = `blur(${(1 - lgIn) * 12}px)`;
          logo.style.transform = `translateX(-50%) translateY(${(1 - lgIn) * -40}px)`;
          const tpIn = first ? easeOut(seg(t, 1.1, 1.8)) : 1;
          tape.style.opacity = band.style.opacity = tpIn;
          tape.style.transform = `translateX(${(1 - tpIn) * -260}px) rotate(-3.6deg)`;
          band.style.transform = `translateX(${(1 - tpIn) * 260}px) rotate(3.2deg)`;
          if (!trackW) trackW = track.scrollWidth / 2;
          if (trackW) track.style.transform = `translateX(${-((t * 90) % trackW)}px)`;
          const ctIn = first ? backOut(seg(t, 1.6, 2.2)) : 1;
          cta.style.opacity = clamp(ctIn);
          if (first && t < 2.2) { cta.style.animation = "none"; cta.style.transform = `translateX(-50%) scale(${0.6 + 0.4 * ctIn})`; }
          else if (cta.style.animation === "none") { cta.style.animation = ""; cta.style.transform = ""; }

          // Cometa (espora completa): cruza de abajo-izquierda a arriba-derecha
          const ck = seg(lt, 0.0, 1.25);
          if (ck > 0 && ck < 1) {
            const e = easeInOut(ck), x = lerp(A.x, B.x, e), y = lerp(A.y, B.y, e), s = 0.85 + 0.25 * e;
            comet.style.opacity = Math.min(seg(ck, 0, 0.15), 1 - seg(ck, 0.78, 1));
            comet.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
            const hx = x + CW / 2 + 0.33 * CW * s, hy = y + CH / 2 - 0.12 * CH * s; // cabeza (escala desde el centro)
            for (let k = 0; k < 5; k++) parts.push({ x: hx - Math.random() * 120, y: hy + Math.random() * 50, vx: -160 - Math.random() * 240, vy: 30 + Math.random() * 90 - 60, r: 2 + Math.random() * 5, l: 0.6 + Math.random() * 0.8, m: 1.4 });
          } else comet.style.opacity = 0;

          // Entrada de golpe del título
          const g1 = seg(lt, 0.55, 1.0), g2 = seg(lt, 0.9, 1.3);
          const out = easeInOut(seg(lt, 7.15, 7.8));
          if (lt > 0.95) once(loop + "a", () => { shake = 1; rings.push({ b: t, x: TC.x, y: 646, s: 0.8 }); burst(TC.x, 646, 46, 620); });
          if (lt > 1.25) once(loop + "b", () => { shake = Math.max(shake, 0.7); rings.push({ b: t, x: TC.x, y: 815, s: 0.6 }); });
          // Gritos del título en reposo
          let punch = 0;
          for (const pt of [3.4, 5.4]) {
            const k = seg(lt, pt, pt + 0.5);
            if (k > 0 && k < 1) punch = Math.max(punch, Math.sin(Math.PI * Math.pow(k, 0.6)));
            if (lt > pt) once(loop + "p" + pt, () => { shake = Math.max(shake, 0.6); rings.push({ b: t, x: TC.x, y: 646, s: 0.55 }); burst(TC.x, 646, 30, 520); });
          }
          shake = Math.max(0, shake - dt * 2.6);
          const sx = Math.sin(t * 93) * 14 * shake, sy = Math.cos(t * 71) * 10 * shake;
          title.style.transform = `translate(${sx}px, ${sy}px)`;
          const e1 = clamp(easeOut(g1));
          t1.style.opacity = e1 * (1 - out);
          t1.style.filter = `blur(${(1 - e1) * 16 + out * 10}px)`;
          t1.style.transform = `scale(${lerp(1.9, 1, e1) * (1 + 0.1 * punch) * (1 - 0.08 * out)})`;
          const e2 = backOut(g2);
          blk.style.opacity = clamp(g2 * 2) * (1 - out);
          blk.style.transform = `translateY(${(1 - e2) * 120 + out * 30}px) scale(${(0.55 + 0.45 * e2) * (1 + 0.04 * punch)})`;
          const s3 = easeOut(seg(lt, 1.4, 2.0));
          sub.style.opacity = s3 * (1 - out);
          sub.style.transform = `translateY(${(1 - s3) * 40}px)`;

          // Lienzo: polvo ambiental, partículas y ondas expansivas
          ctx.clearRect(0, 0, 1080, 1920);
          ctx.fillStyle = "#fff";
          for (const d of dots) {
            const y = (d.y - t * d.s) % 1920, yy = y < 0 ? y + 1920 : y;
            ctx.globalAlpha = d.a;
            ctx.beginPath(); ctx.arc(d.x + Math.sin(t * 0.6 + d.ph) * 18, yy, d.r, 0, Math.PI * 2); ctx.fill();
          }
          for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i]; p.l -= dt; if (p.l <= 0) { parts.splice(i, 1); continue; }
            p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96;
            ctx.globalAlpha = clamp(p.l / p.m) * 0.95;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
          rctx.clearRect(0, 0, 1080, 1920);
          for (let i = rings.length - 1; i >= 0; i--) {
            const k = (t - rings[i].b) / 1.1; if (k >= 1) { rings.splice(i, 1); continue; }
            rctx.beginPath(); rctx.arc(rings[i].x, rings[i].y, 120 + 820 * easeOut(k), 0, Math.PI * 2);
            rctx.strokeStyle = `rgba(255,255,255,${rings[i].s * Math.pow(1 - k, 1.4)})`;
            rctx.lineWidth = 2 + 12 * (1 - k); rctx.stroke();
          }
        });
      },
      onHide() { if (stop) stop(); stop = null; },
    };
  })();

  // «Récord a vencer» (elegida por el cliente) va primero: es la variante por defecto.
  registerVariants("inicio", [V2, V1, V3]);
})();
