import type { NextConfig } from "next";

/**
 * En el deploy de PRODUCCIÓN de Vercel, el CRM es obligatorio: si faltan (o
 * están mal escritas) las variables de Supabase el build falla con un mensaje
 * claro, en vez de publicar un tótem que guarda partidas solo en local.
 * En local y en previews se permite construir sin CRM.
 */
if (process.env.VERCEL_ENV === "production") {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const llave = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "").trim();
  const faltan: string[] = [];
  if (!/^https:\/\/[^\s/]+/.test(url)) faltan.push("NEXT_PUBLIC_SUPABASE_URL (con https://)");
  if (!llave) faltan.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  if (faltan.length > 0) {
    throw new Error(
      `Faltan variables del CRM en Vercel (Production): ${faltan.join(", ")}. ` +
        "Configúralas en Project Settings → Environment Variables y vuelve a desplegar.",
    );
  }
}

const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  // El totem corre en kiosk sin sufijos de ruta; trailingSlash facilita
  // servir el export estático desde cualquier carpeta.
  trailingSlash: true,
};

export default nextConfig;
