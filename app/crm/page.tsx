"use client";

import Link from "next/link";
import { NoraverLogo } from "@/components/NoraverLogo";
import { CrmApp } from "@/components/crm/CrmApp";

/**
 * CRM del Gritómetro en página completa (/crm), pensada para abrirla desde
 * el celular o un computador. El marco de marca global (BrandFrame) se
 * oculta en esta ruta, así que el logo va dentro de la página.
 * El body del tótem no tiene scroll: esta página desplaza su propio <main>.
 */
export default function CrmPage() {
  return (
    <main className="h-dvh w-full select-text overflow-y-auto overscroll-contain">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
        <header className="flex items-center justify-between gap-4">
          <NoraverLogo size="sm" />
          <div className="flex items-center gap-3">
            <span className="font-display hidden text-lg text-white/90 sm:inline sm:text-xl">
              CRM Gritómetro
            </span>
            <Link
              href="/"
              className="flex min-h-11 items-center whitespace-nowrap rounded-full border-2 border-white/70 px-4 py-2 text-base text-white active:bg-white/15"
            >
              Ir al juego
            </Link>
          </div>
        </header>
        <CrmApp />
      </div>
    </main>
  );
}
