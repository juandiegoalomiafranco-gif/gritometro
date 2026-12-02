import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./styles/mockup-base.css";
import "./styles/mockup-screens.css";
import { StageShell } from "@/components/stage/StageShell";
import { CLASE_ENFASIS, SUPERFICIE, superficieVars } from "@/lib/brand";
import { SincronizadorCrm } from "@/components/crm/SincronizadorCrm";

/*
 * Tipografía oficial de la marca (carpeta GRITOMETRO NORAVER 2 / FONTS):
 * - Tondu: títulos, botones y números.
 * - Neo Sans: textos.
 * - Myriad Pro: leyendas legales y claim.
 * Neo Sans y Myriad Pro tienen licencia comercial: no publicar el repo sin revisarlo.
 */
const tondu = localFont({
  src: "./fonts/tondu.woff2",
  display: "swap",
  variable: "--font-display",
});

const neoSans = localFont({
  src: "./fonts/neo-sans.woff2",
  display: "swap",
  variable: "--font-body",
});

const myriad = localFont({
  src: "./fonts/myriad-pro.woff2",
  display: "swap",
  variable: "--font-legal",
});

const SUPABASE_ORIGEN = /^https:\/\/[^\s/]+/.exec(
  (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim(),
)?.[0];

export const metadata: Metadata = {
  title: "Noraver Garganta",
  description: "Juego de voz de Noraver Garganta para tótem.",
  // App de kiosco: no debe indexarse.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0099A2",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${tondu.variable} ${neoSans.variable} ${myriad.variable}`}
    >
      {/* Opciones aprobadas en los mockups: palabra destacada en bloque
          blanco y superficie clara elegida en lib/brand.ts (SUPERFICIE). */}
      <body
        className={CLASE_ENFASIS}
        data-superficie={SUPERFICIE}
        style={superficieVars() as React.CSSProperties}
      >
        {/* Abre la conexión con Supabase por adelantado (DNS + TLS): el
            primer envío de partida no paga ese costo. React la sube al head. */}
        {SUPABASE_ORIGEN && <link rel="preconnect" href={SUPABASE_ORIGEN} crossOrigin="anonymous" />}
        {/* Envía al CRM (Supabase) las partidas que quedaron sin conexión. */}
        <SincronizadorCrm />
        <StageShell>{children}</StageShell>
      </body>
    </html>
  );
}
