// Kopya ng retail-api/src/utils/messenger.js (agarang feedback sa form). Panatilihing pareho.
// ============================================================================
// Messenger ID / Name: ang paraan ng komunikasyon ng RDT sa may-ari ng negosyo.
// Tinatanggap: username (juan.delacruz), numero ng profile (100012345678901),
// link (facebook.com/juan.delacruz, fb.com/…, m.me/…, messenger.com/t/…,
// facebook.com/profile.php?id=…, facebook.com/share/<code>), O ang PANGALAN
// sa Messenger (hal. "Juan Dela Cruz") para sa hindi techy na user.
// Iniimbak: malinis na ID ("juan.delacruz", "100012345678901", "share/AbC123")
// o ang pangalan (buo ang malaki/maliit na titik). May link lang ang ID.
// ============================================================================
const USERNAME = /^[a-z0-9][a-z0-9.]{3,49}$/i; // username ng Facebook: letra, numero at tuldok
const SHARE = /^share\/(?:[a-z]\/)?[a-z0-9]{6,32}$/i;
const FB_HOSTS = /^(?:www\.|m\.|web\.|mbasic\.)?(?:facebook\.com|fb\.com|messenger\.com|m\.me)$/i;
const RESERVED = new Set(["profile.php", "people", "pages", "groups", "watch", "marketplace", "events", "login", "home.php", "messages", "t"]);

export const MESSENGER_HINT = "Ilagay ang pangalan mo sa Messenger, o ang username/link ng Facebook mo (hal. Juan Dela Cruz o juan.delacruz).";
// Pangalan: letra (kasama ang ñ at may tuldik), espasyo, tuldok, gitling at kudlit; 2–60; may 2+ letra
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{1,59}$/u;
// Salitang walang espasyo na itina-type (hindi link): username lang kapag may tuldok o numero
// (hal. juan.delacruz, juan23). Ang "nena" o "Nena" ay pangalan, para hindi mapunta ang link
// sa m.me/nena na baka account ng ibang tao. Ang galing sa link (facebook.com/nena) ay username.
const looksLikeUsername = (s, preferUsername) => USERNAME.test(s) && (preferUsername || /[.\d]/.test(s));
// "juan dela cruz" → "Juan Dela Cruz" (kapag puro maliit na titik ang tinype)
const titleCase = (s) => (s === s.toLowerCase() ? s.replace(/(^|[\s.'’-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : s);

// preferUsername: para sa Facebook Page ng RDT (laging username, hal. "rdtsystemsph")
export function normalizeMessengerId(raw, { preferUsername = false } = {}) {
  let s = String(raw ?? "").trim();
  if (!s) return "";
  if (s.length > 200) return null;
  if (SHARE.test(s)) return s; // naka-save na anyo (hal. ine-edit sa SuperAdmin)
  let fromLink = false;
  if (s.startsWith("@")) { s = s.slice(1); fromLink = true; }
  if (/[/.]/.test(s) && /(facebook\.com|fb\.com|messenger\.com|m\.me)/i.test(s)) {
    let url;
    try { url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
    if (!FB_HOSTS.test(url.hostname)) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    const id = url.searchParams.get("id");
    if (parts[0] === "profile.php" && /^\d{5,20}$/.test(id || "")) return id;
    if (parts[0] === "people" && /^\d{5,20}$/.test(parts[2] || "")) return parts[2];
    if (parts[0] === "share") {
      const code = parts.slice(0, 3).join("/");
      return SHARE.test(code) ? code : null;
    }
    if (parts[0] === "t" && parts[1]) s = parts[1]; // messenger.com/t/<id>
    else if (parts[0] && !RESERVED.has(parts[0].toLowerCase())) s = parts[0];
    else return null;
    fromLink = true;
  }
  if (/^\d{5,20}$/.test(s)) return s;
  if (looksLikeUsername(s, preferUsername || fromLink)) return s.toLowerCase();
  if (fromLink) return null;
  const name = titleCase(s.replace(/\s+/g, " "));
  return NAME.test(name) && (name.match(/\p{L}/gu) || []).length >= 2 ? name : null;
}

// Username/numero/share (may link) o pangalan lang?
export const isMessengerLinkable = (id) => !!id && (/^share\//.test(id) || /^\d{5,20}$/.test(id) || (USERNAME.test(id) && id === id.toLowerCase()));

// Link para buksan ang usapan / profile
export const messengerLink = (id) => (!isMessengerLinkable(id) ? "" : id.startsWith("share/") ? `https://www.facebook.com/${id}` : `https://m.me/${id}`);

// Mungkahing username ng Admin mula sa Messenger ID / Name (hal. "Juan Dela Cruz" → "juandelacruz").
// Walang mungkahi para sa numero o share link (hindi madaling tandaan).
export function suggestUsername(id) {
  if (!id || /^share\//.test(id) || /^\d+$/.test(id)) return "";
  const u = id.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "").replace(/[^a-z0-9._-]/g, "").replace(/^[._-]+|[._-]+$/g, "").slice(0, 40);
  return u.length >= 3 ? u : "";
}

// Link papunta sa Facebook Page ng RDT, may ref (lumalabas sa webhook kung gagamitin balang araw)
// at text (kung suportado ng Messenger, nakasulat na ang mensahe; kung hindi, naka-copy ito).
export const pageMessageLink = (page, { ref = "", text = "" } = {}) => {
  const q = new URLSearchParams();
  if (ref) q.set("ref", ref);
  if (text) q.set("text", text);
  const qs = q.toString();
  return `https://m.me/${encodeURIComponent(page)}${qs ? `?${qs}` : ""}`;
};
