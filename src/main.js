import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "./router/index.js";
import "./pwa.js";

import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-icons/font/bootstrap-icons.css";
import "./styles/tables.css";
import "bootstrap/dist/js/bootstrap.bundle.min.js";

// Lazy na page na wala na pagkatapos ng bagong deploy → i-reload nang isang beses
window.addEventListener("vite:preloadError", (e) => {
  try { if (sessionStorage.getItem("retailStaleReload")) return; sessionStorage.setItem("retailStaleReload", "1"); } catch { return; }
  e.preventDefault();
  window.location.reload();
});

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount("#app");
