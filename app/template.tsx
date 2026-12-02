"use client";

import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import { useIdleReset } from "@/hooks/useIdleReset";
import { rutaSinStage } from "@/components/stage/StageShell";

/**
 * `template.tsx` se re-monta en cada navegacion: transicion de ruta
 * sobria (fundido) y auto-reset de kiosk. Dentro del lienzo del tótem
 * ocupa los 1080×1920 (absolute inset-0); en /crm y /staff, el viewport.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  useIdleReset();
  const pathname = usePathname() ?? "/";
  const enStage = !rutaSinStage(pathname);

  return (
    <motion.div
      className={enStage ? "absolute inset-0" : "h-dvh w-full"}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
