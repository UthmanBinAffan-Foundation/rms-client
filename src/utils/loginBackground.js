// ============================================================================
// Background ng login page ayon sa uri ng negosyo (public/images/bg-*.webp).
// Isang negosyo → sariling background; dalawa o higit pa, Super Admin o hindi
// pa kilala → default. May Christmas edition ang lahat (utils/season.js).
// Isang larawan lang ang dina-download: ang tugma sa screen.
// ============================================================================
export const BG_KEYS = {
  BIGASAN: "bigasan",
  SARI_SARI: "sari-sari",
  GENERAL_MERCHANDISE: "gen-merchandise",
  MINI_GROCERY: "mini-grocery",
  OTHER_RETAIL: "retail",
};

export function bgUrls(type, xmas) {
  const key = BG_KEYS[type];
  const p = `/images/bg-${key ? `${key}-` : ""}${xmas ? "xmas-" : ""}`;
  return {
    land: `${p}landscape-1280.webp`,
    landLg: `${p}landscape-1920.webp`,
    port: `${p}portrait-720.webp`,
    portLg: `${p}portrait-1080.webp`,
  };
}

// Ang larawang gagamitin ng screen na ito (kapareho ng mga @media sa LoginView)
export function bgForScreen(urls) {
  const is = (q) => window.matchMedia(q).matches;
  if (is("(orientation: portrait)")) {
    return is("(min-width: 600px), (min-resolution: 2dppx)") ? urls.portLg : urls.port;
  }
  return is("(min-width: 1400px), (min-width: 900px) and (min-resolution: 2dppx)") ? urls.landLg : urls.land;
}

// Tinatandaan ng device ang huling negosyo para tama agad ang background sa susunod na bukas
const LS = "loginBgType";
export function savedBgType() {
  try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch { return {}; }
}
export function saveBgType(slug, type) {
  try { localStorage.setItem(LS, JSON.stringify({ [slug]: type || null })); } catch { /* puno o naka-block ang storage */ }
}
