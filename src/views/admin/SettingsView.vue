<script setup>
import { ref, reactive, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { BUSINESS_TYPES, FEATURE_LABELS, PAYMENT_LABELS } from "../../utils/labels.js";
import AddonsCard from "../../components/AddonsCard.vue";
import PrinterSettingsCard from "../../components/PrinterSettingsCard.vue";

const auth = useAuthStore();
const loading = ref(true);
const error = ref("");
const saved = ref(false);
const busy = ref(false);
const options = ref({ featureKeys: [], paymentMethods: [] });
const limits = ref(null);
const form = reactive({
  profile: { businessName: "", ownerName: "", address: "", contactNumber: "", messengerId: "" },
  enabledBusinessTypes: [], primaryBusinessType: "",
  features: {}, allowNegativeStock: false, enabledPaymentMethods: [],
  cashierMaxDiscountPct: 0, creditLimitPolicy: "BLOCK", defaultCreditLimit: 5000, cashierCanPayout: false, cashierAttendance: false, cashierExpenses: false, expiryWarnDays: 30, posLayout: "BUTTONS", codeType: "BARCODE", labelMultiProduct: false, posPriceEdit: false,
  printing: { method: "BROWSER", cashDrawer: false, drawerPin: 2 },
});

async function load() {
  loading.value = true;
  try {
    const { data } = await api.get("/settings");
    options.value = data.options;
    limits.value = data.tenant.limits;
    for (const k of Object.keys(form.profile)) form.profile[k] = data.tenant[k] || "";
    form.enabledBusinessTypes = [...data.tenant.enabledBusinessTypes];
    form.primaryBusinessType = data.tenant.primaryBusinessType || "";
    form.features = { ...data.settings.features };
    form.printing = { method: "BROWSER", cashDrawer: false, drawerPin: 2, ...(data.settings.printing || {}) };
    for (const k of ["allowNegativeStock", "enabledPaymentMethods", "cashierMaxDiscountPct", "creditLimitPolicy", "cashierCanPayout", "cashierAttendance", "cashierExpenses", "expiryWarnDays", "posLayout", "codeType", "labelMultiProduct", "posPriceEdit"]) form[k] = data.settings[k] ?? form[k];
    form.defaultCreditLimit = (data.settings.defaultCreditLimitC ?? 500000) / 100;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}

// Pagpalit ng business types → i-suggest ang default features (hindi pinipilit)
async function applyDefaults() {
  if (!confirm("Palitan ang feature toggles ayon sa default ng mga piniling business type?")) return;
  const { data } = await api.get("/settings/feature-defaults", { params: { types: form.enabledBusinessTypes.join(",") } });
  form.features = { ...data };
}

async function save() {
  busy.value = true;
  error.value = "";
  saved.value = false;
  if (form.allowNegativeStock && !confirm("Payagan ang negative stock? Makakabenta kahit kulang ang stock (naka-record sa audit log).")) {
    form.allowNegativeStock = false;
  }
  try {
    await api.patch("/settings", form);
    await auth.refreshMe();
    saved.value = true;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div style="max-width: 860px;">
    <h5 class="fw-bold mb-3"><i class="bi bi-gear me-2"></i>Settings</h5>
    <div v-if="loading" class="text-center py-5"><span class="spinner-border"></span></div>
    <template v-else>
      <div v-if="error" class="alert alert-danger small">{{ error }}</div>
      <div v-if="saved" class="alert alert-success small py-2"><i class="bi bi-check-circle me-1"></i>Na-save.</div>

      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body">
          <h6 class="fw-bold">Profile ng negosyo</h6>
          <div class="row g-2">
            <div class="col-md-6"><label class="form-label small" for="sBiz">Pangalan *</label><input id="sBiz" v-model="form.profile.businessName" class="form-control form-control-sm" maxlength="120" /></div>
            <div class="col-md-6"><label class="form-label small" for="sOwner">May-ari</label><input id="sOwner" v-model="form.profile.ownerName" class="form-control form-control-sm" maxlength="120" /></div>
            <div class="col-md-6"><label class="form-label small" for="sContact">Contact</label><input id="sContact" v-model="form.profile.contactNumber" class="form-control form-control-sm" maxlength="30" /></div>
            <div class="col-md-6"><label class="form-label small" for="sMsg">Messenger ID / Name <span class="text-muted">(dito kayo kakausapin ng RDT)</span></label><input id="sMsg" v-model="form.profile.messengerId" type="text" maxlength="200" autocapitalize="words" class="form-control form-control-sm" placeholder="hal. Juan Dela Cruz o juan.delacruz" /></div>
            <div class="col-12"><label class="form-label small" for="sAddr">Address</label><input id="sAddr" v-model="form.profile.address" class="form-control form-control-sm" maxlength="200" /></div>
          </div>
          <div v-if="limits" class="small text-muted mt-2">
            Limit ng plan: {{ limits.branches || "walang limit" }} branch · {{ limits.users || "walang limit" }} active users · {{ limits.products || "walang limit" }} products
          </div>
        </div>
      </div>

      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body">
          <h6 class="fw-bold">Uri ng negosyo</h6>
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span v-for="bt in BUSINESS_TYPES.filter((b) => form.enabledBusinessTypes.includes(b.key))" :key="bt.key" class="badge text-bg-primary fw-normal py-2 px-3"><i :class="['bi', bt.icon, 'me-1']"></i>{{ bt.label }}</span>
            <a href="#addons" class="small ms-1">Magdagdag (Add-ons)</a>
          </div>
          <div class="d-flex flex-wrap align-items-center gap-2">
            <label class="small" for="sPrimary">Pangunahin:</label>
            <select id="sPrimary" v-model="form.primaryBusinessType" class="form-select form-select-sm w-auto">
              <option v-for="k in form.enabledBusinessTypes" :key="k" :value="k">{{ BUSINESS_TYPES.find((b) => b.key === k)?.label }}</option>
            </select>
            <button class="btn btn-sm btn-outline-primary ms-auto" :disabled="!form.enabledBusinessTypes.length" @click="applyDefaults">
              <i class="bi bi-magic me-1"></i>Gamitin ang default features
            </button>
          </div>
        </div>
      </div>

      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body">
          <h6 class="fw-bold">Features</h6>
          <div class="row">
            <div v-for="k in options.featureKeys" :key="k" class="col-md-6">
              <div class="form-check form-switch">
                <input :id="`f-${k}`" v-model="form.features[k]" class="form-check-input" type="checkbox" />
                <label class="form-check-label small" :for="`f-${k}`">{{ FEATURE_LABELS[k] || k }}</label>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body">
          <h6 class="fw-bold">POS at payments</h6>
          <div class="mb-2 small fw-semibold">Payment methods</div>
          <div class="d-flex flex-wrap gap-3 mb-3">
            <div v-for="m in options.paymentMethods" :key="m" class="form-check">
              <input :id="`pm-${m}`" v-model="form.enabledPaymentMethods" class="form-check-input" type="checkbox" :value="m" :disabled="m === 'CASH'" />
              <label class="form-check-label small" :for="`pm-${m}`">{{ PAYMENT_LABELS[m] }}</label>
            </div>
          </div>
          <div class="row g-2">
            <div class="col-md-6">
              <label class="form-label small" for="sDisc">Max discount ng cashier nang walang Admin PIN (%)</label>
              <input id="sDisc" v-model.number="form.cashierMaxDiscountPct" type="number" min="0" max="100" step="0.5" class="form-control form-control-sm" />
            </div>
            <div class="col-md-6">
              <label class="form-label small" for="sDefLimit">Default na credit limit ng bagong customer (₱)</label>
              <input id="sDefLimit" v-model="form.defaultCreditLimit" type="number" min="0" step="0.01" class="form-control form-control-sm" aria-describedby="sDefLimitHelp" />
              <div id="sDefLimitHelp" class="form-text">Para sa bagong customer na ginawa sa POS, ng cashier, o sa Customers page (puwedeng palitan kada customer). 0 = bawal mag-utang hangga't hindi binabago ng Admin.</div>
            </div>
            <div class="col-md-6">
              <label class="form-label small" for="sCredit">Lampas sa credit limit</label>
              <select id="sCredit" v-model="form.creditLimitPolicy" class="form-select form-select-sm">
                <option value="BLOCK">Bawal</option><option value="WARN">Pwede kapag may Admin PIN</option>
              </select>
            </div>
            <div class="col-md-6">
              <label class="form-label small" for="sPosLayout">Pagpili ng produkto sa POS</label>
              <select id="sPosLayout" v-model="form.posLayout" class="form-select form-select-sm" aria-describedby="sPosLayoutHelp">
                <option value="BUTTONS">Mga button ayon sa category (may icon) (default)</option>
                <option value="SEARCH">Search box na may autofill</option>
              </select>
              <div id="sPosLayoutHelp" class="form-text">Ito ang unang lalabas sa POS; puwede itong i-toggle sa POS mismo (Buttons / Search bar), at naaalala iyon kada device. Isa lang ang lalabas sa POS. Sa mga button: walang search box, pero gumagana pa rin ang barcode scanner. Ang icon ay puwedeng palitan o alisin sa Products.</div>
            </div>
            <div class="col-md-6">
              <label class="form-label small" for="sCodeType">Code ng produkto sa label</label>
              <select id="sCodeType" v-model="form.codeType" class="form-select form-select-sm" aria-describedby="sCodeTypeHelp">
                <option value="BARCODE">Barcode (pahabang guhit)</option>
                <option value="QR">QR code (parisukat)</option>
              </select>
              <div id="sCodeTypeHelp" class="form-text">Iisa ang code ng produkto; ito lang ang itsura sa label. Ang QR ay nababasa ng camera ng phone o ng 2D scanner (hindi ng karaniwang laser scanner).</div>
            </div>
          </div>
          <div class="form-check form-switch mt-3">
            <input id="sPriceEdit" v-model="form.posPriceEdit" class="form-check-input" type="checkbox" aria-describedby="sPriceEditHelp" />
            <label class="form-check-label small" for="sPriceEdit">Puwedeng palitan ang presyo ng item sa POS</label>
            <div id="sPriceEditHelp" class="form-text mt-0">Para sa bentang iyon lang; hindi nagbabago ang presyo ng produkto. Puwede ito sa cashier kahit walang Admin PIN, at hindi sakop ng max discount. Nakatala sa Audit Log ang bawat palit.</div>
          </div>
          <div class="form-check form-switch mt-2">
            <input id="sLabelMulti" v-model="form.labelMultiProduct" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" for="sLabelMulti">Puwedeng magsama ng ibang produkto sa iisang print ng barcode / QR</label>
          </div>
          <div class="form-check form-switch mt-2">
            <input id="sPayout" v-model="form.cashierCanPayout" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" for="sPayout">Pwedeng mag-cash-out/payout ang cashier sa sariling shift</label>
          </div>
          <div class="form-check form-switch mt-2">
            <input id="sAttendance" v-model="form.cashierAttendance" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" for="sAttendance">Pwedeng mag-mark ng attendance ang cashier (ngayong araw lang, hindi niya kita ang sahod)</label>
          </div>
          <div class="form-check form-switch mt-2">
            <input id="sCashierExp" v-model="form.cashierExpenses" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" for="sCashierExp">Pwedeng magtala ng gastos ang cashier (cash mula sa sariling shift, ngayong araw; sariling tala lang ang kita niya)</label>
          </div>
          <div class="form-check form-switch mt-2">
            <input id="sNeg" v-model="form.allowNegativeStock" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" for="sNeg">Payagan ang negative stock <span class="text-danger">(hindi inirerekomenda)</span></label>
          </div>
          <div v-if="form.features.expiryTracking" class="d-flex align-items-center gap-2 mt-3 small">
            <label for="sExpDays">Babala sa expiry: ilang araw bago mag-expire</label>
            <input id="sExpDays" v-model.number="form.expiryWarnDays" type="number" min="1" max="365" class="form-control form-control-sm" style="width: 90px" />
          </div>
        </div>
      </div>

      <PrinterSettingsCard v-model="form.printing" />

      <AddonsCard />

      <button class="btn btn-primary" :disabled="busy || !form.enabledBusinessTypes.length" @click="save">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-save ang Settings
      </button>
    </template>
  </div>
</template>
