"use client";

import { useEffect, useRef } from "react";
import type { VarianteMockup } from "@/components/screens/variantes/variantes";

/**
 * Monta una variante copiada de los mockups (html + css + onShow/onHide)
 * exactamente como lo hace docs/mockups/index.html: un div.variant-root con la
 * clase `v-<pantalla>-<id>`, el CSS en un <style> y la animación al mostrarse.
 */
export function MockupVariant({
  pantalla,
  variante,
  onMount,
}: {
  pantalla: string;
  variante: VarianteMockup;
  /** Se llama después de onShow (para conectar eventos o datos reales). */
  onMount?: (root: HTMLElement) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const onMountRef = useRef(onMount);
  onMountRef.current = onMount;

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const styleId = `mockup-css-${pantalla}-${variante.id}`;
    let style = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = styleId;
      document.head.appendChild(style);
    }
    style.textContent = variante.css;
    root.innerHTML = variante.html;
    variante.onShow(root);
    onMountRef.current?.(root);
    return () => {
      variante.onHide();
      root.innerHTML = "";
    };
  }, [pantalla, variante]);

  return <div ref={ref} className={`variant-root v-${pantalla}-${variante.id}`} />;
}
