import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "/bench-tracker/",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Bench Progress Tracker",
        short_name: "Bench Tracker",
        description: "Track a 3-day bench plan and progress.",
        theme_color: "#0f172a",
        background_color: "#f8fafc",
        display: "standalone",
        start_url: "/bench-tracker/",
        scope: "/bench-tracker/",
        icons: [
          {
            src: "/bench-tracker/pwa-192.png",
            sizes: "192x192",
            type: "image/png"
          },
          {
            src: "/bench-tracker/pwa-512.png",
            sizes: "512x512",
            type: "image/png"
          },
          {
            src: "/bench-tracker/apple-touch-icon.png",
            sizes: "180x180",
            type: "image/png"
          }
        ]
      }
    })
  ]
});