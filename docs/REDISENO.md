# Rediseño profesional · Gritómetro Noraver Garganta

Feedback del 2026-11-30 sobre las capturas de `docs/capturas/`. Mockups interactivos en `docs/mockups/index.html` (servir con `python3 -m http.server 4173 --directory docs/mockups`).

## Reglas de marca (no negociables)
1. **Cero negro.** Ni `#1D1D1B` ni ningún gris oscuro. Solo: teal `#0099A2`, onda `#1FA4A8`, gris Noraver `#DEDDDC` y blanco.
2. **Solo las 3 fuentes de la carpeta:** Tondu (títulos, botones, números), Neo Sans (textos), Myriad Pro (legales). Sin negrita ni cursiva falsas (`font-synthesis: none`), porque cada fuente tiene un solo peso.
3. **Logos intocables.** tQ y Noraver Garganta nunca juntos. tQ en blanco, solo arriba a la izquierda.
4. **La espora no se modifica:** la misma en las tres dificultades, sin recortes ni puntos apagados.
5. **Solo el fondo Garganta** (teal con ondas). Gripa (naranja) y Gripa Noche (azul) no se usan.

## Diagnóstico
- **Fondo pixelado:** el original de 4500×8000 se redujo a 1080×1920 en WebP con pérdida (12 KB). Los bordes de las ondas quedaron en escalera y la tablet los estira ×2 o más. Además usa `background-attachment: fixed`. **Arreglo:** WebP sin pérdida a 2160×3840 (80 KB, se ve nítido en pantallas ×2) y quitar `fixed`. Opcional: redibujar las ondas en SVG.
- **Fuentes "modificadas":** hay 29 usos de `font-semibold`/`font-medium`/`font-bold` sobre fuentes de un solo peso, y el navegador inventa una negrita falsa. También hay tracking muy abierto en textos pequeños.
- **Negro:** `--color-ink`/`#1D1D1B` aparece 46 veces en 16 archivos: «SI PUEDES», «FUNCIONA», «DESAFÍO», «DEL DÍA», «legendario», textos de tarjetas claras, teclado, medidor, confeti y el nivel máximo de cada dificultad.
- **Espora alterada:** `components/Espora.tsx` apaga puntos según la dificultad. Se cambia por la espora completa.
- **Logos SVG calcados con VTracer** (bordes algo blandos). Pedir a la marca los vectores originales de Illustrator.

## Plan por fases
| Fase | Qué | Archivos |
|---|---|---|
| R0 | Aprobar mockups y respuestas a las preguntas | `docs/mockups/` |
| R1 | Base: fondo nítido, tokens sin negro, fuentes sin sintéticos, marco sin «Gritómetro», sin claim y sin tQ abajo; tQ arriba a la izquierda | `globals.css`, `brand.ts`, `BrandFrame.tsx`, `NoraverLogo.tsx`, `public/brand/` |
| R2 | Inicio y Cómo funciona: logo grande, sin eyebrow, textos y botones grandes | `app/page.tsx`, `app/instructions/page.tsx` |
| R3 | Elige tu desafío: tarjetas alternadas, espora completa, textos nuevos, «Volver» grande | `app/difficulty/page.tsx`, `lib/difficulties.ts`, `Espora.tsx` |
| R4 | Juego, resultado (sin claim), nombre y ranking sin negro y más grandes | `app/play`, `app/result`, `app/name`, `app/leaderboard` |
| R5 | Niveles y puntajes (según la decisión) | `lib/difficulties.ts`, `app/play/page.tsx` |
| R6 | Animación del puntaje: conteo, escalera de niveles, cambio de nombre al cruzar umbrales, golpe final y onda | `app/result/page.tsx` |
| R7 | Verificación: capturas 1080×1920, tsc, lint, build, pruebas; revisión en la tablet | `docs/capturas/` |

## Niveles y puntajes actuales
Puntaje = pico en escala 0–100 (tras la curva de la dificultad) × multiplicador.

| Fácil ×1 (máx. 100) | Intermedio ×1,5 (máx. 150) | Difícil ×2 (máx. 200) |
|---|---|---|
| Susurro 0–29 | Susurro 0–59 | Susurro 0–99 |
| Voz 30–59 | Voz normal 60–97 | Voz 100–149 |
| ¡Grito! 60–100 | Grito 98–127 | Grito fuerte 150–183 |
| | ¡Grito brutal! 128–150 | ¡Brutal! 184–195 |
| | | ¡Legendario! 196–200 |

Problemas: Legendario exige el 99% de la potencia medible; «Susurro» llega a 99 puntos en Difícil; los nombres cambian entre dificultades; las tarjetas dicen «sostén X s», pero el puntaje sale del pico.

## Feedback 2 (2026-11-30, sobre los mockups)
- **Elige tu desafío:** solo el nombre de la dificultad y los segundos. **Los mismos 5 segundos en las tres**; lo que cambia es lo difícil que es subir (curva) y el multiplicador. En la app: `sustainMs` y la duración iguales en las tres dificultades (`lib/difficulties.ts`).
- **Juego:** mucho más emocionante. Quitar «Nivel 0X / 05» y «Siguiente: …». El tiempo se queda, más grande y más abajo. Hay 3 variantes en `docs/mockups/parts/juego.js`.
- **Resultado:** el nombre del nivel se ajusta a una línea (no choca con el número). En la app hay que aplicar el mismo ajuste (`fitText`) en `app/result/page.tsx`.
- **Ranking:** se ve amontonado; 3 opciones tipográficas y de layout en `parts/ranking.js`.
- **Inicio:** gusta, pero se ve simple; 3 variantes más innovadoras en `parts/inicio.js`.

## Feedback 3 (2026-12-01)
- **Inicio:** se elige «Récord a vencer» con proporciones nuevas (logo ~600 px, botón de 132 px de alto). **Juego:** «Arco de potencia». **Ranking:** «Tabla limpia» sin espora (corona lineal para el #1). **Resultado:** el logo Noraver reemplaza la espora.
- **¡Brutal! y ¡Grito brutal! pasan a ¡Megagrito!** (ya está en la app, en `lib/difficulties.ts`).
- **Verde claro `#1FA4A8`** como superficie opcional (selector «Tarjeta clara» en los mockups) y como acento en chips, pistas y teclas.
- **Sistema de proporciones** para la app: márgenes de 96, títulos de 104, héroe de 160, botón principal de 132 px de alto con letra de 46, siempre en y=1600.
- **CRM en Supabase** (proyecto `gritometro`): ver `docs/CRM.md` y `supabase/migrations/`.
