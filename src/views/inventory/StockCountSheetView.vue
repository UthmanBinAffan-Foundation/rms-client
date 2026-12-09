<script setup>
import { ref, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { fmtM, breakdown } from "../../utils/qty.js";

// ============================================================================
// Count sheet: ilagay ang nabilang (pwedeng "sako + kg" kapag may malaking unit).
// Sine-save kada linya (pag-alis sa field). Submit → Approve = itatama ang stock.
// ============================================================================

const route = useRoute();
const router = useRouter();
const count = ref(null);
const loading = ref(true);
const error = ref("");
const busy = ref(false);
const search = ref("");
const onlyUncounted = ref(false);
const saving = ref({}); // product → true habang nagse-save
const lineErr = ref({});
// Input kada linya: { big: "", base: "" }
const entry = ref({});

const bigUnit = (l) => [...(l.units || [])].filter((u) => u.factorM > 1000).sort((a, b) => b.factorM - a.factorM)[0];
// Naka-save na bilang → "sako" + "kg" na input
const splitEntry = (l) => {
  if (l.countedM === null) return { big: "", base: "" };
  const big = bigUnit(l);
  if (!big || l.countedM < big.factorM) return { big: "", base: String(l.countedM / 1000) };
  const whole = Math.floor(l.countedM / big.factorM);
  return { big: String(whole), base: String((l.countedM - whole * big.factorM) / 1000) };
};

async function load() {
  loading.value = true;
  try {
    count.value = (await api.get(`/stock-counts/${route.params.id}`)).data;
    const e = {};
    for (const l of count.value.lines) e[l.product] = splitEntry(l);
    entry.value = e;
  } catch (err) {
    error.value = errMsg(err);
  } finally {
    loading.value = false;
  }
}

const editable = computed(() => count.value?.status === "OPEN");
const lines = computed(() => {
  const s = search.value.trim().toLowerCase();
  return (count.value?.lines || []).filter((l) => (!s || l.name.toLowerCase().includes(s) || l.sku.toLowerCase().includes(s)) && (!onlyUncounted.value || l.countedM === null));
});
const stats = computed(() => {
  const ls = count.value?.lines || [];
  return { total: ls.length, counted: ls.filter((l) => l.countedM !== null).length, variance: ls.filter((l) => l.countedM !== null && l.varianceM !== 0).length };
});

// Kabuuan sa base unit: (sako × laman) + kg
const totalInput = (l) => {
  const e = entry.value[l.product];
  const big = bigUnit(l);
  const b = Number(e.big || 0), k = Number(e.base || 0);
  if (e.big === "" && e.base === "") return null;
  return (big ? b * big.factorM / 1000 : 0) + k;
};

async function saveLine(l) {
  const total = totalInput(l);
  lineErr.value = { ...lineErr.value, [l.product]: "" };
  saving.value = { ...saving.value, [l.product]: true };
  try {
    // Ipadala bilang base unit (pinagsama na ang sako + kg)
    const counted = total === null ? null : String(+total.toFixed(3));
    await api.patch(`/stock-counts/${count.value._id}/lines`, { lines: [{ product: l.product, counted, unit: l.baseUnit }] });
    const fresh = (await api.get(`/stock-counts/${count.value._id}`)).data;
    const nl = fresh.lines.find((x) => x.product === l.product);
    Object.assign(l, nl);
  } catch (e) {
    lineErr.value = { ...lineErr.value, [l.product]: errMsg(e) };
  } finally {
    saving.value = { ...saving.value, [l.product]: false };
  }
}
async function saveReason(l) {
  try {
    await api.patch(`/stock-counts/${count.value._id}/lines`, { lines: [{ product: l.product, reason: l.reason }] });
  } catch (e) {
    lineErr.value = { ...lineErr.value, [l.product]: errMsg(e) };
  }
}

async function action(name, confirmText) {
  if (confirmText && !confirm(confirmText)) return;
  busy.value = true;
  error.value = "";
  try {
    await api.post(`/stock-counts/${count.value._id}/${name}`);
    if (name === "cancel") return router.push("/stock-counts");
    await load();
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div>
    <div v-if="loading" class="text-center py-5"><span class="spinner-border"></span></div>
    <template v-else-if="count">
      <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
        <router-link to="/stock-counts" class="btn btn-sm btn-light" aria-label="Bumalik"><i class="bi bi-arrow-left"></i></router-link>
        <h5 class="fw-bold mb-0">{{ count.countNo }}</h5>
        <span class="badge" :class="{ OPEN: 'text-bg-primary', SUBMITTED: 'text-bg-warning', APPROVED: 'text-bg-success', CANCELLED: 'text-bg-secondary' }[count.status]">{{ count.status }}</span>
        <span class="small text-muted">{{ count.notes }}</span>
        <div class="ms-auto d-flex gap-2">
          <template v-if="count.status === 'OPEN'">
            <button class="btn btn-sm btn-outline-danger" :disabled="busy" @click="action('cancel', 'I-cancel ang stock count na ito?')">Cancel</button>
            <button class="btn btn-sm btn-primary" :disabled="busy || !stats.counted" @click="action('submit')"><i class="bi bi-send me-1"></i>I-submit</button>
          </template>
          <template v-else-if="count.status === 'SUBMITTED'">
            <button class="btn btn-sm btn-outline-secondary" :disabled="busy" @click="action('reopen')">Buksan ulit</button>
            <button class="btn btn-sm btn-success" :disabled="busy" @click="action('approve', `I-approve? Itatama ang stock ng ${stats.variance} produkto ayon sa bilang. Hindi na ito mababawi (pero pwedeng mag-adjust).`)">
              <i class="bi bi-check2-circle me-1"></i>I-approve
            </button>
          </template>
        </div>
      </div>

      <div v-if="error" class="alert alert-danger small">{{ error }}</div>
      <div class="d-flex flex-wrap gap-2 align-items-center mb-2">
        <div class="input-group input-group-sm" style="max-width: 260px;">
          <span class="input-group-text"><i class="bi bi-search"></i></span>
          <input v-model="search" class="form-control" placeholder="Hanapin" aria-label="Hanapin" />
        </div>
        <div class="form-check form-switch mb-0">
          <input id="unc" v-model="onlyUncounted" class="form-check-input" type="checkbox" />
          <label class="form-check-label small" for="unc">Hindi pa nabibilang lang</label>
        </div>
        <span class="ms-auto small">Nabilang: <strong>{{ stats.counted }}/{{ stats.total }}</strong> · May diperensya: <strong>{{ stats.variance }}</strong></span>
      </div>

      <div class="card border-0 shadow-sm">
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead><tr><th>Produkto</th><th class="text-end">System</th><th style="min-width: 220px;">Nabilang</th><th class="text-end">Diperensya</th><th style="min-width: 160px;">Dahilan</th></tr></thead>
            <tbody>
              <tr v-for="l in lines" :key="l.product" :class="{ 'table-success': l.countedM !== null && l.varianceM === 0, 'table-warning': l.countedM !== null && l.varianceM !== 0 }">
                <td><div class="fw-semibold">{{ l.name }}</div><div class="small text-muted">{{ l.sku }}</div></td>
                <td class="text-end small text-nowrap">{{ fmtM(l.systemM) }} {{ l.baseUnit }}</td>
                <td>
                  <div v-if="editable" class="d-flex gap-1 align-items-center">
                    <template v-if="bigUnit(l)">
                      <input v-model="entry[l.product].big" class="form-control form-control-sm" style="width: 70px;" inputmode="decimal" :aria-label="`${bigUnit(l).code} ng ${l.name}`" @change="saveLine(l)" />
                      <span class="small">{{ bigUnit(l).code }} +</span>
                    </template>
                    <input v-model="entry[l.product].base" class="form-control form-control-sm" style="width: 90px;" inputmode="decimal" :aria-label="`Bilang ng ${l.name}`" @change="saveLine(l)" />
                    <span class="small">{{ l.baseUnit }}</span>
                    <span v-if="saving[l.product]" class="spinner-border spinner-border-sm text-secondary"></span>
                  </div>
                  <span v-else-if="l.countedM !== null">{{ fmtM(l.countedM) }} {{ l.baseUnit }}</span>
                  <span v-else class="text-muted small">hindi nabilang</span>
                  <div v-if="l.countedM !== null && bigUnit(l)" class="small text-muted">{{ breakdown(l.countedM, { baseUnit: { code: l.baseUnit }, units: l.units }) }}</div>
                  <div v-if="lineErr[l.product]" class="small text-danger">{{ lineErr[l.product] }}</div>
                </td>
                <td class="text-end fw-semibold text-nowrap" :class="l.varianceM < 0 ? 'text-danger' : l.varianceM > 0 ? 'text-success' : ''">
                  <template v-if="l.countedM !== null">{{ l.varianceM > 0 ? "+" : "" }}{{ fmtM(l.varianceM) }}</template>
                </td>
                <td>
                  <input v-if="editable && l.countedM !== null && l.varianceM !== 0" v-model="l.reason" class="form-control form-control-sm" maxlength="200" placeholder="optional" :aria-label="`Dahilan ng ${l.name}`" @change="saveReason(l)" />
                  <span v-else class="small">{{ l.reason }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
    <div v-else class="alert alert-danger small">{{ error }}</div>
  </div>
</template>
