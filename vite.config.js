import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// PWA ay sa Phase 6 (gaya ng LPG: vite-plugin-pwa)
export default defineConfig({
  plugins: [vue()],
  server: { port: 5173, strictPort: true },
});
