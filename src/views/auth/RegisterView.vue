<script setup>
import { ref, reactive, watch, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { BUSINESS_TYPES } from "../../utils/labels.js";
import { normalizeMessengerId, messengerLink, pageMessageLink, suggestUsername, MESSENGER_HINT } from "../../utils/messenger.js";

// Self-registration (✅ Phase 6a): PENDING hanggang i-approve ng SuperAdmin; walang auto-login.
const form = reactive({ businessType: "", businessName: "", slug: "", ownerName: "", contactNumber: "", address: "", messengerId: "", username: "", password: "", confirm: "" });
const slugState = ref(null); // { available, reason }
const error = ref("");
const busy = ref(false);
// Naaalala ang tagumpay (hal. bumalik mula sa Messenger o nag-reload) para hindi mag-register ulit
const DONE_KEY = "register-done";
const done = ref((() => { try { return JSON.parse(sessionStorage.getItem(DONE_KEY) || "null"); } catch { return null; } })());

// Messenger ID: agarang feedback habang nagta-type
const msgId = computed(() => normalizeMessengerId(form.messengerId));
const msgOk = computed(() => !!msgId.value);
const msgBad = computed(() => form.messengerId.trim().length > 2 && msgId.value === null);
const msgLink = computed(() => messengerLink(msgId.value));

// Username ng Admin: kusang mula sa Messenger ID / Name hanggang galawin ito ng user
let touchedUser = false;
watch(msgId, (id) => { if (!touchedUser && id) { const u = suggestUsername(id); if (u) form.username = u; } });
function onUserInput() { touchedUser = true; }

// Facebook Page ng RDT (sine-set ng SuperAdmin). Kapag wala, karaniwang "Mag-register" lang.
const page = ref("");
onMounted(async () => {
  try { page.value = (await api.get("/auth/register-info")).data.messengerPage || ""; } catch { /* ok: walang Messenger step */ }
});
const messageText = (d) => [
  "Hi RDT! Nag-register po ako.",
  `Negosyo: ${d.businessName}`,
  `Business ID: ${d.slug}`,
  d.username ? `Username: ${d.username}` : "",
  `Messenger: ${d.messengerId}`,
].filter(Boolean).join("\n");
const messageLink = (d) => pageMessageLink(d.page, { ref: `REG-${d.slug}`, text: messageText(d) });
const copied = ref(false);
async function copyMessage() {
  try { await navigator.clipboard.writeText(messageText(done.value)); copied.value = true; } catch { copied.value = false; }
}
const showPw = ref(false);

// Mungkahing Business ID mula sa pangalan ng negosyo
let touchedSlug = false;
const toSlug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
watch(() => form.businessName, (v) => { if (!touchedSlug) form.slug = toSlug(v); });
function onSlugInput() { touchedSlug = true; form.slug = toSlug(form.slug); }

let timer = null;
watch(() => form.slug, (v) => {
  clearTimeout(timer);
  slugState.value = null;
  if (v.length < 3) return;
  timer = setTimeout(async () => {
    try { slugState.value = (await api.get("/auth/slug-available", { params: { slug: v } })).data; } catch { /* ok */ }
  }, 400);
});

async function submit() {
  error.value = "";
  if (!msgOk.value) { error.value = MESSENGER_HINT; return; }
  if (form.password !== form.confirm) { error.value = "Hindi magkapareho ang password."; return; }
  // Buksan ang bagong tab NGAYON (habang pindot pa), dahil hinaharangan ng browser ang
  // popup na binuksan pagkatapos maghintay sa server. Kapag pumalya ang registration, isasara ito.
  const win = page.value ? window.open("", "_blank") : null;
  busy.value = true;
  try {
    const { confirm, businessType, ...rest } = form;
    const body = { ...rest, enabledBusinessTypes: [businessType], primaryBusinessType: businessType };
    const r = (await api.post("/auth/register", body)).data;
    const d = { ...r, businessName: form.businessName.trim(), username: form.username.trim().toLowerCase(), messengerId: msgId.value, page: page.value };
    done.value = d;
    sessionStorage.setItem(DONE_KEY, JSON.stringify(d));
    if (d.page) {
      copyMessage(); // para i-paste kung hindi nakasulat na sa Messenger
      if (win) win.location.href = messageLink(d);
      else window.location.href = messageLink(d); // naharang ang popup: dito na lang buksan
    }
  } catch (e) {
    win?.close();
    error.value = errMsg(e, "Hindi ma-register.");
  } finally {
    busy.value = false;
  }
}
function newRegistration() {
  sessionStorage.removeItem(DONE_KEY);
  window.location.reload();
}
</script>

<template>
  <div class="login-bg">
    <div class="w-100" style="max-width: 520px;">
      <div class="glass-card">
        <div class="glass-head text-center py-3">
          <img src="/icons/logo-96.png" alt="" class="app-logo" width="56" height="56" style="filter: drop-shadow(0 3px 8px rgba(0,0,0,.3));" />
          <h5 class="fw-bold mb-0 mt-1">Mag-register ng Negosyo</h5>
          <small class="opacity-75">RDT Retail Management System</small>
        </div>

        <div v-if="done" class="card-body p-4 text-center">
          <div class="mb-2" style="font-size: 2.5rem;">✅</div>
          <p class="fw-semibold mb-1">{{ done.message }}</p>
          <p class="small text-muted">Business ID: <strong>{{ done.slug }}</strong> — gamitin ito sa pag-login kapag na-approve na.</p>

          <div v-if="done.page" class="text-start border rounded-3 p-3 mb-3 bg-light">
            <div class="fw-semibold small mb-1"><i class="bi bi-messenger text-primary me-1"></i>Huling hakbang: i-send ang mensahe sa Messenger</div>
            <p class="small text-muted mb-2">Bumukas ang Messenger papunta sa RDT Systems. Pindutin ang <strong>Send</strong> para makilala namin kayo at ma-approve agad. Kung blangko ang mensahe, i-paste lang (naka-copy na).</p>
            <pre class="small bg-white border rounded p-2 mb-2" style="white-space: pre-wrap;">{{ messageText(done) }}</pre>
            <div class="d-flex flex-wrap gap-2">
              <a :href="messageLink(done)" target="_blank" rel="noopener" class="btn btn-primary btn-sm"><i class="bi bi-messenger me-1"></i>Buksan ang Messenger</a>
              <button type="button" class="btn btn-outline-secondary btn-sm" @click="copyMessage"><i class="bi me-1" :class="copied ? 'bi-check2' : 'bi-clipboard'"></i>{{ copied ? "Naka-copy" : "Kopyahin ang mensahe" }}</button>
            </div>
          </div>

          <router-link to="/login" class="btn btn-outline-primary">Bumalik sa Login</router-link>
          <div class="small mt-2"><button type="button" class="btn btn-link btn-sm p-0" @click="newRegistration">Mag-register ng ibang negosyo</button></div>
        </div>

        <form v-else class="card-body p-4" @submit.prevent="submit">
          <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
          <div class="row g-2">
            <div class="col-12">
              <label class="form-label small fw-semibold" for="rBiz">Pangalan ng negosyo *</label>
              <input id="rBiz" v-model="form.businessName" type="text" maxlength="120" class="form-control form-control-sm" placeholder="hal. Juan Bigasan at Sari-Sari" required />
            </div>
            <div class="col-12">
              <label class="form-label small fw-semibold" for="rSlug">Business ID * <span class="text-muted fw-normal">(ita-type sa login)</span></label>
              <input id="rSlug" v-model="form.slug" type="text" maxlength="40" autocapitalize="none" class="form-control form-control-sm" required @input="onSlugInput" />
              <div v-if="slugState" class="form-text" :class="slugState.available ? 'text-success' : 'text-danger'">
                <i :class="slugState.available ? 'bi bi-check-circle' : 'bi bi-x-circle'"></i>
                {{ slugState.available ? "Available" : slugState.reason }}
              </div>
            </div>
            <div class="col-12">
              <label class="form-label small fw-semibold">Uri ng negosyo * <span class="text-muted fw-normal">(pumili ng isa)</span></label>
              <div class="d-flex flex-wrap gap-2" role="radiogroup" aria-label="Uri ng negosyo">
                <label v-for="bt in BUSINESS_TYPES" :key="bt.key" class="btn btn-sm" :class="form.businessType === bt.key ? 'btn-primary' : 'btn-outline-secondary'">
                  <input v-model="form.businessType" type="radio" name="bizType" class="d-none" :value="bt.key" /><i :class="['bi', bt.icon, 'me-1']"></i>{{ bt.label }}
                </label>
              </div>
              <div class="form-text">Kasama ang isang uri ng negosyo at isang branch. Puwedeng magdagdag pagkatapos (Settings → Add-ons, may dagdag na bayad).</div>
            </div>
            <div class="col-sm-6">
              <label class="form-label small fw-semibold" for="rOwner">May-ari</label>
              <input id="rOwner" v-model="form.ownerName" type="text" maxlength="120" class="form-control form-control-sm" />
            </div>
            <div class="col-sm-6">
              <label class="form-label small fw-semibold" for="rContact">Contact number</label>
              <input id="rContact" v-model="form.contactNumber" type="tel" maxlength="30" class="form-control form-control-sm" />
            </div>
            <div class="col-12">
              <label class="form-label small fw-semibold" for="rAddr">Address</label>
              <input id="rAddr" v-model="form.address" type="text" maxlength="200" class="form-control form-control-sm" />
            </div>
            <div class="col-12">
              <label class="form-label small fw-semibold" for="rMsg">Messenger ID / Name * <span class="text-muted fw-normal">(dito namin kayo kakausapin)</span></label>
              <input id="rMsg" v-model="form.messengerId" type="text" maxlength="200" autocapitalize="words" autocomplete="name"
                class="form-control form-control-sm" :class="{ 'is-invalid': msgBad, 'is-valid': msgOk }" placeholder="hal. Juan Dela Cruz o juan.delacruz" required aria-describedby="rMsgHelp" />
              <div id="rMsgHelp" class="form-text">
                <template v-if="msgOk">
                  <i class="bi bi-check-circle text-success"></i> {{ msgId }}
                  <template v-if="msgLink"> · <a :href="msgLink" target="_blank" rel="noopener">Tingnan kung kayo ito</a></template>
                </template>
                <span v-else-if="msgBad" class="text-danger">Pangalan (letra lang) o username/link ng Facebook ang ilagay. Hindi puwede ang email o numero ng telepono.</span>
                <template v-else>Ang pangalan ninyo sa Messenger, gaya ng nakikita ng iba. Kung alam ninyo, puwede rin ang username o link ng Facebook profile.</template>
              </div>
            </div>
            <div class="col-12"><hr class="my-1"><small class="text-muted">Admin account ng negosyo</small></div>
            <div class="col-12">
              <label class="form-label small fw-semibold" for="rUser">Username *</label>
              <input id="rUser" v-model="form.username" type="text" maxlength="40" autocapitalize="none" autocomplete="username" class="form-control form-control-sm" required @input="onUserInput" />
              <div class="form-text">Kusang galing sa Messenger ID / Name. Puwedeng palitan (maliliit na letra, numero, . _ -).</div>
            </div>
            <div class="col-sm-6">
              <label class="form-label small fw-semibold" for="rPw">Password * (min. 8)</label>
              <div class="input-group input-group-sm">
                <input id="rPw" v-model="form.password" :type="showPw ? 'text' : 'password'" autocomplete="new-password" class="form-control" required />
                <button class="btn btn-outline-secondary" type="button" :aria-label="showPw ? 'Itago' : 'Ipakita'" @click="showPw = !showPw"><i :class="showPw ? 'bi bi-eye-slash' : 'bi bi-eye'"></i></button>
              </div>
            </div>
            <div class="col-sm-6">
              <label class="form-label small fw-semibold" for="rPw2">Ulitin ang password *</label>
              <input id="rPw2" v-model="form.confirm" :type="showPw ? 'text' : 'password'" autocomplete="new-password" class="form-control form-control-sm" required />
            </div>
          </div>
          <button type="submit" class="btn btn-primary w-100 fw-semibold mt-3"
            :disabled="busy || !form.businessType || !msgOk || form.password.length < 8 || (slugState && !slugState.available)">
            <span v-if="busy" class="spinner-border spinner-border-sm me-2"></span>
            <template v-if="page"><i class="bi bi-messenger me-1"></i>Mag-register at i-message kami sa Messenger</template>
            <template v-else>Mag-register</template>
          </button>
          <div v-if="page" class="form-text text-center">Bubukas ang Messenger para ma-send ninyo ang registration sa RDT Systems.</div>
          <div class="text-center small mt-3">May account na? <router-link to="/login" class="fw-semibold">Mag-login</router-link></div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-bg {
  min-height: 100vh; min-height: 100dvh; display: flex; align-items: center; justify-content: center; padding: 1rem;
  position: relative;
  background: radial-gradient(circle at 20% 20%, #1e88e5 0%, #0d47a1 45%, #0b1f2a 100%) fixed;
}
.login-bg::before { content: ""; position: fixed; inset: 0; background: rgba(5, 15, 25, 0.3); pointer-events: none; }
.login-bg > * { position: relative; }
.glass-card {
  background: rgba(255, 255, 255, 0.85); backdrop-filter: blur(20px) saturate(150%); -webkit-backdrop-filter: blur(20px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.6); border-radius: 1.25rem; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.28); overflow: hidden;
}
.glass-head { background: rgba(13, 110, 253, 0.85); color: #fff; }
</style>
