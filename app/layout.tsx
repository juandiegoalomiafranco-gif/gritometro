import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { BrandFrame } from "@/components/BrandFrame";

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

export const metadata: Metadata = {
  title: "Gritómetro · Noraver Garganta",
  description: "Grita todo lo que quieras. Noraver protege tu garganta.",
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
      <body>
        <BrandFrame />
        {children}
      </body>
    </html>
  );
}
