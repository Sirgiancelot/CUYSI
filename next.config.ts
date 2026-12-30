import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Sin el botón flotante «N» de las herramientas de desarrollo (esquina
  // inferior izquierda): no forma parte de la app y solo aparece en modo dev.
  devIndicators: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Permite el uso del micrófono (dictado por voz) incluso cuando la app se
  // abre dentro de un iframe del mismo origen o desde la PWA instalada.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Permissions-Policy", value: "microphone=*, camera=(self), geolocation=(self)" },
        ],
      },
    ];
  },
};

export default nextConfig;
