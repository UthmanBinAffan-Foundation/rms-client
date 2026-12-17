// retail-frontend/vite.config.js
import { defineConfig } from "file:///E:/SAAS/retail/retail-frontend/node_modules/vite/dist/node/index.js";
import vue from "file:///E:/SAAS/retail/retail-frontend/node_modules/@vitejs/plugin-vue/dist/index.mjs";
import { VitePWA } from "file:///E:/SAAS/retail/retail-frontend/node_modules/vite-plugin-pwa/dist/index.js";
var vite_config_default = defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icons/apple-touch-icon.png", "icons/favicon-32.png", "icons/favicon-64.png", "icons/logo-96.png"],
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        globIgnores: ["**/icons/icon-logo.*"],
        // pinagkunan lang ng mga icon
        navigateFallback: "/index.html",
        // Huwag i-cache ang API (laging live ang benta at stock)
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        importScripts: ["push-sw.js"]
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
          { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      }
    })
  ],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true }
});
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsicmV0YWlsLWZyb250ZW5kL3ZpdGUuY29uZmlnLmpzIl0sCiAgInNvdXJjZXNDb250ZW50IjogWyJjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfZGlybmFtZSA9IFwiRTpcXFxcU0FBU1xcXFxyZXRhaWxcXFxccmV0YWlsLWZyb250ZW5kXCI7Y29uc3QgX192aXRlX2luamVjdGVkX29yaWdpbmFsX2ZpbGVuYW1lID0gXCJFOlxcXFxTQUFTXFxcXHJldGFpbFxcXFxyZXRhaWwtZnJvbnRlbmRcXFxcdml0ZS5jb25maWcuanNcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfaW1wb3J0X21ldGFfdXJsID0gXCJmaWxlOi8vL0U6L1NBQVMvcmV0YWlsL3JldGFpbC1mcm9udGVuZC92aXRlLmNvbmZpZy5qc1wiO2ltcG9ydCB7IGRlZmluZUNvbmZpZyB9IGZyb20gXCJ2aXRlXCI7XHJcbmltcG9ydCB2dWUgZnJvbSBcIkB2aXRlanMvcGx1Z2luLXZ1ZVwiO1xyXG5pbXBvcnQgeyBWaXRlUFdBIH0gZnJvbSBcInZpdGUtcGx1Z2luLXB3YVwiO1xyXG5cclxuLy8gUFdBIChnYXlhIG5nIExQRyk6IGluc3RhbGxhYmxlIHNhIEFuZHJvaWQvUEMvTWFjLCBcInByb21wdFwiIG5hIHVwZGF0ZSwgcHVzaCBoYW5kbGVyc1xyXG5leHBvcnQgZGVmYXVsdCBkZWZpbmVDb25maWcoe1xyXG4gIHBsdWdpbnM6IFtcclxuICAgIHZ1ZSgpLFxyXG4gICAgVml0ZVBXQSh7XHJcbiAgICAgIHJlZ2lzdGVyVHlwZTogXCJwcm9tcHRcIixcclxuICAgICAgaW5jbHVkZUFzc2V0czogW1wiaWNvbnMvYXBwbGUtdG91Y2gtaWNvbi5wbmdcIiwgXCJpY29ucy9mYXZpY29uLTMyLnBuZ1wiLCBcImljb25zL2Zhdmljb24tNjQucG5nXCIsIFwiaWNvbnMvbG9nby05Ni5wbmdcIl0sXHJcbiAgICAgIHdvcmtib3g6IHtcclxuICAgICAgICBnbG9iUGF0dGVybnM6IFtcIioqLyoue2pzLGNzcyxodG1sLHN2Zyxwbmcsd29mZjJ9XCJdLFxyXG4gICAgICAgIGdsb2JJZ25vcmVzOiBbXCIqKi9pY29ucy9pY29uLWxvZ28uKlwiXSwgLy8gcGluYWdrdW5hbiBsYW5nIG5nIG1nYSBpY29uXHJcbiAgICAgICAgbmF2aWdhdGVGYWxsYmFjazogXCIvaW5kZXguaHRtbFwiLFxyXG4gICAgICAgIC8vIEh1d2FnIGktY2FjaGUgYW5nIEFQSSAobGFnaW5nIGxpdmUgYW5nIGJlbnRhIGF0IHN0b2NrKVxyXG4gICAgICAgIG5hdmlnYXRlRmFsbGJhY2tEZW55bGlzdDogWy9eXFwvYXBpXFwvL10sXHJcbiAgICAgICAgY2xlYW51cE91dGRhdGVkQ2FjaGVzOiB0cnVlLFxyXG4gICAgICAgIGltcG9ydFNjcmlwdHM6IFtcInB1c2gtc3cuanNcIl0sXHJcbiAgICAgIH0sXHJcbiAgICAgIG1hbmlmZXN0OiB7XHJcbiAgICAgICAgbmFtZTogXCJSRFQgUmV0YWlsXCIsXHJcbiAgICAgICAgc2hvcnRfbmFtZTogXCJSRFQgUmV0YWlsXCIsXHJcbiAgICAgICAgZGVzY3JpcHRpb246IFwiUE9TLCBpbnZlbnRvcnksIHV0YW5nIGF0IHJlcG9ydHMgcGFyYSBzYSB0aW5kYWhhbiwgYmlnYXNhbiBhdCBncm9jZXJ5XCIsXHJcbiAgICAgICAgbGFuZzogXCJmaWxcIixcclxuICAgICAgICB0aGVtZV9jb2xvcjogXCIjMGQ2ZWZkXCIsXHJcbiAgICAgICAgYmFja2dyb3VuZF9jb2xvcjogXCIjZmZmZmZmXCIsXHJcbiAgICAgICAgZGlzcGxheTogXCJzdGFuZGFsb25lXCIsXHJcbiAgICAgICAgc3RhcnRfdXJsOiBcIi9cIixcclxuICAgICAgICBzY29wZTogXCIvXCIsXHJcbiAgICAgICAgaWNvbnM6IFtcclxuICAgICAgICAgIHsgc3JjOiBcIi9pY29ucy9pY29uLTE5Mi5wbmdcIiwgc2l6ZXM6IFwiMTkyeDE5MlwiLCB0eXBlOiBcImltYWdlL3BuZ1wiLCBwdXJwb3NlOiBcImFueVwiIH0sXHJcbiAgICAgICAgICB7IHNyYzogXCIvaWNvbnMvaWNvbi01MTIucG5nXCIsIHNpemVzOiBcIjUxMng1MTJcIiwgdHlwZTogXCJpbWFnZS9wbmdcIiwgcHVycG9zZTogXCJhbnlcIiB9LFxyXG4gICAgICAgICAgeyBzcmM6IFwiL2ljb25zL2ljb24tbWFza2FibGUtNTEyLnBuZ1wiLCBzaXplczogXCI1MTJ4NTEyXCIsIHR5cGU6IFwiaW1hZ2UvcG5nXCIsIHB1cnBvc2U6IFwibWFza2FibGVcIiB9LFxyXG4gICAgICAgIF0sXHJcbiAgICAgIH0sXHJcbiAgICB9KSxcclxuICBdLFxyXG4gIHNlcnZlcjogeyBwb3J0OiA1MTczLCBzdHJpY3RQb3J0OiB0cnVlIH0sXHJcbiAgcHJldmlldzogeyBwb3J0OiA0MTczLCBzdHJpY3RQb3J0OiB0cnVlIH0sXHJcbn0pO1xyXG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQW9SLFNBQVMsb0JBQW9CO0FBQ2pULE9BQU8sU0FBUztBQUNoQixTQUFTLGVBQWU7QUFHeEIsSUFBTyxzQkFBUSxhQUFhO0FBQUEsRUFDMUIsU0FBUztBQUFBLElBQ1AsSUFBSTtBQUFBLElBQ0osUUFBUTtBQUFBLE1BQ04sY0FBYztBQUFBLE1BQ2QsZUFBZSxDQUFDLDhCQUE4Qix3QkFBd0Isd0JBQXdCLG1CQUFtQjtBQUFBLE1BQ2pILFNBQVM7QUFBQSxRQUNQLGNBQWMsQ0FBQyxrQ0FBa0M7QUFBQSxRQUNqRCxhQUFhLENBQUMsc0JBQXNCO0FBQUE7QUFBQSxRQUNwQyxrQkFBa0I7QUFBQTtBQUFBLFFBRWxCLDBCQUEwQixDQUFDLFVBQVU7QUFBQSxRQUNyQyx1QkFBdUI7QUFBQSxRQUN2QixlQUFlLENBQUMsWUFBWTtBQUFBLE1BQzlCO0FBQUEsTUFDQSxVQUFVO0FBQUEsUUFDUixNQUFNO0FBQUEsUUFDTixZQUFZO0FBQUEsUUFDWixhQUFhO0FBQUEsUUFDYixNQUFNO0FBQUEsUUFDTixhQUFhO0FBQUEsUUFDYixrQkFBa0I7QUFBQSxRQUNsQixTQUFTO0FBQUEsUUFDVCxXQUFXO0FBQUEsUUFDWCxPQUFPO0FBQUEsUUFDUCxPQUFPO0FBQUEsVUFDTCxFQUFFLEtBQUssdUJBQXVCLE9BQU8sV0FBVyxNQUFNLGFBQWEsU0FBUyxNQUFNO0FBQUEsVUFDbEYsRUFBRSxLQUFLLHVCQUF1QixPQUFPLFdBQVcsTUFBTSxhQUFhLFNBQVMsTUFBTTtBQUFBLFVBQ2xGLEVBQUUsS0FBSyxnQ0FBZ0MsT0FBTyxXQUFXLE1BQU0sYUFBYSxTQUFTLFdBQVc7QUFBQSxRQUNsRztBQUFBLE1BQ0Y7QUFBQSxJQUNGLENBQUM7QUFBQSxFQUNIO0FBQUEsRUFDQSxRQUFRLEVBQUUsTUFBTSxNQUFNLFlBQVksS0FBSztBQUFBLEVBQ3ZDLFNBQVMsRUFBRSxNQUFNLE1BQU0sWUFBWSxLQUFLO0FBQzFDLENBQUM7IiwKICAibmFtZXMiOiBbXQp9Cg==
