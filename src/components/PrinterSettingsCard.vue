<script setup>
import { ref, computed, watch } from "vue";
import { useAuthStore } from "../stores/auth.js";
import { isAndroid, rawbtOffOnDevice, setRawbtOffOnDevice, sendToRawBT, openDrawer, RAWBT_PLAY_URL } from "../utils/printer.js";
import { testEscPos } from "../utils/escpos.js";

// ============================================================================
// Settings → Printer: browser print o RawBT (Android + Bluetooth thermal printer),
// may gabay sa pag-setup (install → ikonekta ang printer → test print), at
// cash drawer na nakakabit sa printer (RawBT o USB). Sine-save kasama ng "I-save ang Settings".
// ============================================================================
const model = defineModel({ type: Object, required: true }); // { method, cashDrawer, drawerPin }
const auth = useAuthStore();
const android = isAndroid();
const deviceOff = ref(rawbtOffOnDevice());
const testWidth = ref(auth.activeBranch?.receiptWidth || 58);
const step = ref(1);
const rawbt = computed(() => model.value.method === "RAWBT");

watch(deviceOff, (v) => setRawbtOffOnDevice(v));

const testPrint = () => sendToRawBT(testEscPos({ width: testWidth.value, businessName: auth.businessName, drawer: null }));
const testDrawer = () => openDrawer(auth, { reason: "Test mula sa Settings", pin: model.value.drawerPin, method: model.value.method });

const STEPS = [
  { n: 1, t: "I-install ang RawBT" },
  { n: 2, t: "Ikonekta ang printer" },
  { n: 3, t: "Test print" },
];
</script>

<template>
  <div id="printer" class="card border-0 shadow-sm mb-3">
    <div class="card-body">
      <h6 class="fw-bold"><i class="bi bi-printer me-1"></i>Printer ng resibo</h6>
      <div class="d-flex flex-wrap gap-3 mb-2" role="radiogroup" aria-label="Paraan ng pag-print">
        <div class="form-check">
          <input id="prBrowser" v-model="model.method" class="form-check-input" type="radio" value="BROWSER" />
          <label class="form-check-label small" for="prBrowser"><strong>Browser print</strong> (PC, USB/Wi-Fi printer, o Save as PDF)</label>
        </div>
        <div class="form-check">
          <input id="prRawbt" v-model="model.method" class="form-check-input" type="radio" value="RAWBT" />
          <label class="form-check-label small" for="prRawbt"><strong>RawBT</strong> (Android + Bluetooth thermal printer)</label>
        </div>
      </div>

      <template v-if="rawbt">
        <div class="small mb-2" :class="android ? 'text-success' : 'text-muted'">
          <i :class="android ? 'bi bi-phone' : 'bi bi-pc-display'" class="me-1"></i>
          <template v-if="android">Android ang device na ito: RawBT ang gagamitin dito.</template>
          <template v-else>Hindi Android ang device na ito, kaya browser print pa rin dito. RawBT ang gagamitin sa mga Android phone o tablet ng cashier. Gawin ang mga hakbang sa ibaba sa mismong Android device.</template>
        </div>

        <!-- Gabay sa pag-setup -->
        <div class="border rounded-3 p-2 mb-2">
          <div class="d-flex flex-wrap gap-1 mb-2" role="tablist" aria-label="Mga hakbang sa pag-setup ng RawBT">
            <button v-for="s in STEPS" :key="s.n" type="button" role="tab" :aria-selected="step === s.n" class="btn btn-sm" :class="step === s.n ? 'btn-primary' : 'btn-outline-secondary'" @click="step = s.n">{{ s.n }}. {{ s.t }}</button>
          </div>

          <div v-if="step === 1" class="small">
            <p class="mb-2">Libreng app ang <strong>RawBT</strong> na nagpapadala ng resibo sa Bluetooth thermal printer. I-install ito sa Android device na gagamitin sa POS.</p>
            <a :href="RAWBT_PLAY_URL" target="_blank" rel="noopener" class="btn btn-sm btn-success"><i class="bi bi-google-play me-1"></i>Buksan sa Play Store</a>
            <div class="form-text">Kung hindi pa naka-install, kusa ring bubuksan ang Play Store kapag nag-print.</div>
          </div>

          <ol v-else-if="step === 2" class="small mb-0 ps-3">
            <li>I-on ang printer at i-pair sa Bluetooth ng phone (Settings → Bluetooth). Karaniwang PIN: <code>0000</code> o <code>1234</code>.</li>
            <li>Buksan ang RawBT → <strong>Settings</strong> → <strong>Connection method: Bluetooth</strong> → piliin ang printer.</li>
            <li>Sa <strong>Printer</strong> settings: piliin ang lapad ng papel (58mm o 80mm), pareho sa resibo ng branch.</li>
            <li>Sa unang pag-print mula rito, piliin ang RawBT at <strong>"Always"</strong> para hindi na magtanong.</li>
          </ol>

          <div v-else class="small">
            <div class="d-flex flex-wrap align-items-center gap-2">
              <label for="prWidth">Lapad ng papel:</label>
              <select id="prWidth" v-model.number="testWidth" class="form-select form-select-sm w-auto"><option :value="58">58mm</option><option :value="80">80mm</option></select>
              <button type="button" class="btn btn-sm btn-outline-primary" :disabled="!android" @click="testPrint"><i class="bi bi-printer me-1"></i>Mag-test print</button>
            </div>
            <div class="form-text">{{ android ? "Dapat lumabas ang PRINTER TEST na may tuwid na kaliwa at kanan." : "Sa Android device lang gumagana ang test print." }}</div>
          </div>
        </div>

        <div v-if="android" class="form-check small">
          <input id="prDeviceOff" v-model="deviceOff" class="form-check-input" type="checkbox" />
          <label class="form-check-label" for="prDeviceOff">Huwag gamitin ang RawBT sa device na ito (browser print dito)</label>
        </div>
      </template>

      <!-- Cash drawer (RawBT o USB) -->
      <div class="border-top pt-2 mt-2 small">
        <div class="form-check form-switch">
          <input id="prDrawer" v-model="model.cashDrawer" class="form-check-input" type="checkbox" />
          <label class="form-check-label" for="prDrawer"><strong>May cash drawer na nakakabit sa printer</strong> (RJ11/RJ12 cable)</label>
        </div>
        <div class="text-muted">Magkakaroon ng button na "Buksan ang drawer" sa POS, Cash Shift, Cash Count at Expenses.</div>
        <template v-if="model.cashDrawer">
          <ul class="ps-3 my-2">
            <li><strong>RawBT (Android):</strong> walang papel, at kusa ring bubukas sa bawat bagong benta na may cash (hindi sa reprint).</li>
            <li><strong>USB / System (PC):</strong> i-on ang "Open cash drawer" sa printer settings (Printing preferences) ng computer. Maliit na slip ang ipi-print ng button; bubukas din ang drawer kapag nag-print ng resibo.</li>
          </ul>
          <div class="d-flex flex-wrap align-items-center gap-2">
            <template v-if="rawbt">
              <label for="prPin">Drawer pin (RawBT):</label>
              <select id="prPin" v-model.number="model.drawerPin" class="form-select form-select-sm w-auto"><option :value="2">Pin 2 (karaniwan)</option><option :value="5">Pin 5</option></select>
            </template>
            <button type="button" class="btn btn-sm btn-outline-primary" @click="testDrawer"><i class="bi bi-inbox me-1"></i>Subukang buksan</button>
          </div>
          <div v-if="rawbt" class="form-text">Kung hindi bumukas sa Pin 2, subukan ang Pin 5.</div>
        </template>
      </div>
      <div class="form-text">I-save ang Settings para mag-apply sa lahat ng device. Ang test print at test drawer ay hindi kailangang i-save.</div>
    </div>
  </div>
</template>
