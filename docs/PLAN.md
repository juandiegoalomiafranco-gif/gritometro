# Plan · Gritómetro con la marca Noraver Garganta

Tótem táctil vertical (1080×1920). El diseño y la distribución de las pantallas se mantienen; cambian la tipografía, la paleta y los fondos por los oficiales de la carpeta `GRITOMETRO NORAVER 2`.

## Decisiones tomadas (2026-11-30)
- **Fondos:** dos, de la línea Garganta. Oscuro = teal `#0099A2` con ondas `#1FA4A8`. Claro = gris `#DEDDDC`.
- **Tipografía:** Tondu (títulos, botones y números), Neo Sans (textos) y Myriad Pro (legales y claim).
- **Logos:** Noraver Garganta blanco sobre el fondo oscuro; Tecnoquímicas siempre en blanco.
- **Espora:** una por dificultad, cada vez más llena (fácil, intermedio y difícil).
- **Animaciones:** se proponen en texto y se implementan solo al final, después de aprobarlas.

## Fases

### F0 · Preparación de la marca ✅ (2026-11-30)
- Traer los logos oficiales (commit `ad5907d` de la rama `logos-oficiales`).
- Fondos verticales reducidos a 1080×1920 en `public/brand/` (el original de 4500×8000 ocupa ~140 MB de RAM al decodificarse en el tótem).
- Fuentes en `app/fonts/` cargadas con `next/font/local`.
- Espora separada del logo como SVG propio, con 3 niveles de llenado.
- Paleta nueva en `app/globals.css` y `lib/brand.ts`.

### F1 · Marca en todas las pantallas ✅ (2026-11-30, falta aprobación de la diseñadora)
- Inicio, Cómo funciona, Elige tu desafío, juego, resultado, nombre y ranking con la paleta y la tipografía nuevas.
- Mismos textos y misma distribución.
- Cómo funciona: logo Noraver Garganta arriba y tarjetas que alternan claro y oscuro.
- Elige tu desafío: tarjetas con la espora de su nivel.
- Verificación visual a 1080×1920 en el navegador y capturas para que la diseñadora apruebe.

### F2 · Micrófono y ruido ✅ (2026-11-30, falta prueba con el micrófono USB real)
- Arreglar el bloqueo en «calibrando»: pantallas separadas, timeout de 8 s, mensaje con la causa y botón de reintentar.
- Micrófono abierto una sola vez y reutilizado entre partidas; selección y reconexión del micrófono USB.
- Filtro de voz de 150 Hz a 4 kHz.
- Nivel medido en ventanas de ~250 ms: un aplauso o un golpe al micrófono no da 100.
- Piso de ruido medido todo el tiempo por percentil, no con el máximo de 1 s.
- Detección de saturación.
- Panel de staff oculto (5 toques + PIN): medidor en vivo, piso de ruido, micrófono, sensibilidad y recalibrar.
- Prueba con el micrófono USB y ruido de centro comercial simulado.

### F3 · Modo tótem y robustez
- Pantalla completa, pantalla siempre encendida, funcionamiento sin conexión y configuración de Fully Kiosk.
- Leyendas legales, filtro de groserías y ranking que se reinicia cada día.

### F4 · Prueba en sitio y entrega
- Ajuste de la sensibilidad con el ruido real, checklist y guía para el staff.

### F5 · Animaciones (última fase, requiere aprobación)
- Propuesta en texto, aprobación y luego implementación.

## Notas de F1
- El nivel máximo de cada dificultad va en el negro del wordmark (#1D1D1B); los demás niveles en blanco. Si la marca permite un color de energía (p. ej. el naranja de la carpeta), se cambia en `lib/difficulties.ts`.
- Se quitó la «garganta» dibujada a mano (ThroatMark): no es arte oficial. En su lugar, la espora llena en la pantalla de cierre.
- Cómo funciona perdió la línea «Protocolo de medición» para dejar logo + título limpios.

## Notas de F2
- Motor único en `lib/audio/engine.ts` (cálculos puros y probados en `lib/audio/dsp.ts`; `npm test`, 28 pruebas con escenario de centro comercial).
- El micrófono se abre al tocar «Tocar para comenzar» y queda abierto entre partidas; el piso de ruido se mide todo el tiempo (percentil 20 de 10 s, sin capturas, sin silencio digital).
- Un aplauso de 30 ms queda ≥7 dB por debajo de un grito sostenido; el grito se mide igual que antes (con sensibilidad 0 la escala es la misma: −60..0 dBFS).
- Si el micrófono falla antes de jugar: pantalla con la causa, «Reintentar» y «Volver al inicio». Si falla durante la partida, se anula y no se guarda puntaje.
- Panel de staff: 5 toques en la esquina superior derecha del inicio → PIN (por defecto 2580, cambiable con `NEXT_PUBLIC_STAFF_PIN`). Se bloquea solo a los 150 s sin uso.
- **Calibración en sitio:** con la «Prueba de grito», un grito fuerte a un palmo del micrófono debe marcar 85–95. Si no, ajustar la sensibilidad. Si aparece «Satura», bajar la ganancia del micrófono, no la sensibilidad.
- Para F3: en Fully Kiosk activar la reproducción de audio sin gesto, para que el micrófono arranque al encender el tótem sin que alguien toque.

## Pendiente
- Repo privado: Neo Sans y Myriad Pro tienen licencia comercial y el repo es público. **No hacer push hasta decidirlo.**
- Originales vectoriales del logo y de la espora (los SVG actuales están calcados).
- Fecha del evento, modelo del micrófono y acceso al tótem para probar.
