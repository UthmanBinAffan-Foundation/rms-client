import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { VitePWA } from "vite-plugin-pwa";

// PWA (gaya ng LPG): installable sa Android/PC/Mac, "prompt" na update, push handlers
export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icons/apple-touch-icon.png", "icons/favicon-32.png", "icons/favicon-64.png", "icons/logo-96.png"],
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // icon-logo: pinagkunan lang ng mga icon. Ang PDF library (Data Backup) ay dina-download lang kapag ginamit
        globIgnores: ["**/icons/icon-logo.*", "**/assets/{jspdf,html2canvas,purify,index.es}*"],
        navigateFallback: "/index.html",
        // Huwag i-cache ang API (laging live ang benta at stock)
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        importScripts: ["push-sw.js"],
        // Barcode reader (zxing .wasm, ~1 MB): hindi kasama sa unang install; kina-cache sa unang
        // pindot ng Scan para gumana rin offline pagkatapos.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.endsWith(".wasm"),
            handler: "CacheFirst",
            options: { cacheName: "barcode-wasm", expiration: { maxEntries: 4 } },
          },
        ],
      },
      manifest: {
        name: "RDT Retail",
        short_name: "RDT Retail",
        description: "POS, inventory, utang at reports para sa tindahan, bigasan at grocery",
        lang: "fil",
        theme_color: "#0d6efd",
        background_color: "#ffffff",
        display: "standalone",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
