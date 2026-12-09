<script setup>
import { ref, reactive, computed, watch, onMounted, nextTick } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import ProductPicker from "../../components/ProductPicker.vue";
import { pesoC, pesoMC, fmtM } from "../../utils/qty.js";
import { DOC_STATUS_BADGE } from "../../utils/labels.js";

// ============================================================================
// Isang editor para sa Purchase Order (po), Goods Receipt (gr) at Supplier Return (sr).
// Draft → pwedeng i-edit. GR/Return: "I-post" = papasok/lalabas ang stock (atomic).
// ============================================================================

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const KIND = {
  gr: { api: "/goods-receipts", title: "Goods Receipt", no: "grNo", icon: "bi-box-arrow-in-down" },
  po: { api: "/purchase-orders", title: "Purchase Order", no: "poNo", icon: "bi-file-earmark-text" },
  sr: { api: "/supplier-returns", title: "Return sa Supplier", no: "returnNo", icon: "bi-arrow-return-left" },
};
const kind = computed(() => route.params.kind);
const K = computed(() => KIND[kind.value]);
const isNew = computed(() => route.params.id === "new");

const doc = ref(null);
const loading = ref(true);
const busy = ref(false);
const error = ref("");
const notice = ref("");
const dirty = ref(false);
const suppliers = ref([]);
const openPOs = ref([]);
const postedGRs = ref([]);
const form = reactive({ supplier: "", po: "", gr: "", invoiceRef: "", receivedDate: "", deliveryCharge: "", expectedDate: "", notes: "", reason: "", lines: [] });

const editable = computed(() => isNew.value || doc.value?.status === "DRAFT");
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
const toDateInput = (d) => (d ? new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }) : "");
const fmtDate = (d) => (d ? new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : "");

// Mga produkto (para sa unit choices)
const products = ref({});
async function fetchProducts(ids) {
  const need = [...new Set(ids.map(String))].filter((id) => !products.value[id]);
  if (!need.length) return;
  const { data } = await api.get("/products", { params: { ids: need.join(","), status: "all", limit: 200 } });
  for (const p of data.rows) products.value[p._id] = p;
}

function fromDoc(d) {
  doc.value = d;
  Object.assign(form, {
    supplier: d.supplier || "", po: d.po || "", gr: d.gr || "", invoiceRef: d.invoiceRef || "",
    receivedDate: toDateInput(d.receivedDate) || today(), deliveryCharge: d.deliveryChargeC ? String(d.deliveryChargeC / 100) : "",
    expectedDate: toDateInput(d.expectedDate), notes: d.notes || "", reason: d.reason || "",
    lines: d.lines.map((l) => ({ product: l.product, name: l.name, baseUnit: l.baseUnit, unit: l.unitCode, qty: String(l.qtyM / 1000), unitCost: String(l.unitCostC / 100), lotNo: l.lotNo || "", expiryDate: l.expiryDate ? new Date(l.expiryDate).toISOString().slice(0, 10) : "" })),
  });
  // Ang deep watcher sa form ay tatakbo pa pagkatapos nito — i-reset pagkalipas
  nextTick(() => { dirty.value = false; });
}

async function load() {
  loading.value = true;
  error.value = "";
  try {
    suppliers.value = (await api.get("/suppliers")).data;
    if (kind.value === "gr") openPOs.value = (await api.get("/purchase-orders", { params: { status: "ORDERED,PARTIAL", limit: 100 } })).data.rows;
    if (kind.value === "sr") postedGRs.value = (await api.get("/goods-receipts", { params: { status: "POSTED", limit: 50 } })).data.rows;
    if (isNew.value) {
      // GR mula sa PO (galing sa "Tanggapin" ng PO)
      if (kind.value === "gr" && route.query.po) {
        const { data } = await api.post(K.value.api, { po: route.query.po, receivedDate: today() });
        return router.replace(`/purchasing/gr/${data._id}`);
      }
      doc.value = null;
      Object.assign(form, { supplier: "", po: "", gr: "", invoiceRef: "", receivedDate: today(), deliveryCharge: "", expectedDate: "", notes: "", reason: "", lines: [] });
    } else {
      const { data } = await api.get(`${K.value.api}/${route.params.id}`);
      await fetchProducts(data.lines.map((l) => l.product));
      fromDoc(data);
    }
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
watch(() => [route.params.kind, route.params.id], () => { notice.value = ""; load(); });
watch(form, () => { if (!loading.value) dirty.value = true; }, { deep: true });

// ------------------------------- Mga linya --------------------------------
const unitsOf = (l) => products.value[String(l.product)]?.units || [];
const unitOf = (l) => unitsOf(l).find((u) => u.code === l.unit);
// GR: lot at expiry para sa produktong may expiry tracking
const hasExpiry = (l) => kind.value === "gr" && !!auth.features.expiryTracking && !!products.value[String(l.product)]?.trackExpiry;
const lineTotal = (l) => Math.round((Number(l.qty) || 0) * (Number(l.unitCost) || 0) * 100);
const subtotal = computed(() => form.lines.reduce((a, l) => a + lineTotal(l), 0));
const totalPreview = computed(() => subtotal.value + (kind.value === "gr" ? Math.round((Number(form.deliveryCharge) || 0) * 100) : 0));

async function addProduct(p) {
  products.value[p._id] = p;
  const existing = form.lines.find((l) => String(l.product) === p._id);
  if (existing) { notice.value = `Nasa listahan na ang ${p.name}.`; return; }
  const buyUnits = p.units.filter((u) => u.buy);
  const unit = [...(buyUnits.length ? buyUnits : p.units)].sort((a, b) => b.factorM - a.factorM)[0];
  let unitCost = "";
  try {
    const hint = (await api.get("/goods-receipts/cost-hints", { params: { products: p._id } })).data[p._id];
    const mc = kind.value === "sr" ? hint?.avgCostMC : hint?.lastCostMC || hint?.avgCostMC;
    if (mc) unitCost = String(Math.round((mc * unit.factorM) / 1e6) / 100);
  } catch { /* walang hint — ok lang */ }
  form.lines.push({ product: p._id, name: p.name, baseUnit: p.baseUnit.code, unit: unit.code, qty: "", unitCost, lotNo: "", expiryDate: "" });
}
// Pagpalit ng unit → i-convert ang cost kada unit
function changeUnit(l, code) {
  const from = unitOf(l);
  const to = unitsOf(l).find((u) => u.code === code);
  if (from && to && l.unitCost) l.unitCost = String(Math.round((Number(l.unitCost) * to.factorM) / from.factorM * 100) / 100);
  l.unit = code;
}

// ------------------------------- Pag-save --------------------------------
const body = () => {
  const lines = form.lines.map((l) => ({ product: l.product, unit: l.unit, qty: l.qty, unitCost: l.unitCost || "0", ...(hasExpiry(l) ? { lotNo: l.lotNo, expiryDate: l.expiryDate } : {}) }));
  if (kind.value === "po") return { supplier: form.supplier, expectedDate: form.expectedDate || null, notes: form.notes, lines };
  if (kind.value === "gr") {
    return { ...(form.po ? {} : { supplier: form.supplier }), invoiceRef: form.invoiceRef, receivedDate: form.receivedDate, deliveryCharge: form.deliveryCharge || "0", notes: form.notes, lines };
  }
  return { ...(form.gr ? { gr: form.gr } : { gr: null, supplier: form.supplier }), reason: form.reason, lines };
};

async function save({ quiet = false } = {}) {
  busy.value = true;
  error.value = "";
  try {
    let data;
    if (isNew.value) {
      data = (await api.post(K.value.api, body())).data;
      await router.replace(`/purchasing/${kind.value}/${data._id}`);
    } else {
      data = (await api.patch(`${K.value.api}/${doc.value._id}`, body())).data;
      await fetchProducts(data.lines.map((l) => l.product));
      fromDoc(data);
    }
    if (!quiet) notice.value = "Na-save ang draft.";
    return data;
  } catch (e) {
    error.value = errMsg(e);
    return null;
  } finally {
    busy.value = false;
  }
}

// GR: pumili ng PO → kukunin ang natitirang linya
async function choosePO() {
  if (!form.po) return;
  busy.value = true;
  error.value = "";
  try {
    if (isNew.value) {
      const { data } = await api.post(K.value.api, { po: form.po, receivedDate: form.receivedDate });
      return router.replace(`/purchasing/gr/${data._id}`);
    }
    const { data } = await api.patch(`${K.value.api}/${doc.value._id}`, { po: form.po });
    await fetchProducts(data.lines.map((l) => l.product));
    fromDoc(data);
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
function chooseGR() {
  const g = postedGRs.value.find((x) => x._id === form.gr);
  if (g) form.supplier = g.supplier;
}

async function act(path, confirmText) {
  if (confirmText && !confirm(confirmText)) return;
  if (editable.value && (dirty.value || isNew.value)) {
    const saved = await save({ quiet: true });
    if (!saved) return;
    if (isNew.value) return; // ire-reload sa bagong URL; pindutin ulit
  }
  busy.value = true;
  error.value = "";
  try {
    const { data } = await api.post(`${K.value.api}/${doc.value._id}/${path}`);
    await fetchProducts(data.lines.map((l) => l.product));
    fromDoc(data);
    notice.value = {
      post: kind.value === "gr" ? "Na-post — naidagdag na sa stock." : "Na-post — naibawas na sa stock.",
      order: "Naka-ORDERED na ang PO.", cancel: "Na-cancel.", close: "Isinara ang PO.",
    }[path] + (data.alreadyPosted ? " (Na-post na ito dati — walang dinoble.)" : "");
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}

const postConfirm = computed(() => kind.value === "gr"
  ? `I-post ang Goods Receipt? Madadagdag sa stock ng ${auth.activeBranch?.name} ang ${form.lines.length} produkto at maa-update ang average cost. Hindi na ito mababago.`
  : `I-post ang return? Mababawas sa stock ng ${auth.activeBranch?.name}. Hindi na ito mababago.`);

const canSave = computed(() => form.lines.length && (form.supplier || form.po || form.gr) && form.lines.every((l) => Number(l.qty) > 0));

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <router-link :to="`/purchasing?tab=${kind}`" class="btn btn-sm btn-light" aria-label="Bumalik"><i class="bi bi-arrow-left"></i></router-link>
      <h5 class="fw-bold mb-0"><i :class="['bi', K.icon, 'me-2']"></i>{{ isNew ? `Bagong ${K.title}` : doc?.[K.no] }}</h5>
      <span v-if="doc" class="badge" :class="DOC_STATUS_BADGE[doc.status]">{{ doc.status }}</span>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <div class="ms-auto d-flex flex-wrap gap-2">
        <template v-if="editable">
          <button v-if="doc" class="btn btn-sm btn-outline-danger" :disabled="busy" @click="act('cancel', 'I-cancel ito?')">Cancel</button>
          <button class="btn btn-sm btn-outline-primary" :disabled="busy || !canSave" @click="save()"><i class="bi bi-save me-1"></i>I-save ang draft</button>
          <button v-if="kind !== 'po' && doc" class="btn btn-sm btn-success" :disabled="busy || !canSave" @click="act('post', postConfirm)"><i class="bi bi-check2-circle me-1"></i>I-post</button>
          <button v-if="kind === 'po' && doc" class="btn btn-sm btn-primary" :disabled="busy || !canSave" @click="act('order', 'Markahan bilang ORDERED (naipadala na sa supplier)?')"><i class="bi bi-send me-1"></i>Mark as Ordered</button>
        </template>
        <template v-else-if="kind === 'po' && doc">
          <button v-if="doc.status === 'ORDERED'" class="btn btn-sm btn-outline-danger" :disabled="busy" @click="act('cancel', 'I-cancel ang PO?')">Cancel PO</button>
          <button v-if="doc.status === 'PARTIAL'" class="btn btn-sm btn-outline-dark" :disabled="busy" @click="act('close', 'Isara ang PO kahit kulang ang natanggap?')">Isara (kulang)</button>
          <router-link v-if="['ORDERED', 'PARTIAL'].includes(doc.status)" :to="`/purchasing/gr/new?po=${doc._id}`" class="btn btn-sm btn-success"><i class="bi bi-box-arrow-in-down me-1"></i>Tanggapin</router-link>
        </template>
      </div>
    </div>

    <div v-if="loading" class="text-center py-5"><span class="spinner-border"></span></div>
    <template v-else>
      <div v-if="error" class="alert alert-danger small">{{ error }}</div>
      <div v-if="notice" class="alert alert-success small py-2 d-flex">{{ notice }}<button class="btn-close ms-auto small" aria-label="Isara" @click="notice = ''"></button></div>
      <div v-if="isNew && kind !== 'po'" class="alert alert-light border small py-2">I-save muna bilang draft, tapos pindutin ang <strong>I-post</strong> para {{ kind === "gr" ? "madagdag" : "mabawas" }} sa stock.</div>

      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body">
          <div class="row g-2">
            <div v-if="kind === 'gr'" class="col-md-4">
              <label class="form-label small fw-semibold" for="dPo">Mula sa PO (optional)</label>
              <select id="dPo" v-model="form.po" class="form-select form-select-sm" :disabled="!editable || busy" @change="choosePO">
                <option value="">Walang PO</option>
                <option v-if="doc?.po && !openPOs.some((p) => p._id === doc.po)" :value="doc.po">{{ doc.poNo }}</option>
                <option v-for="p in openPOs" :key="p._id" :value="p._id">{{ p.poNo }} — {{ p.supplierName }} ({{ p.status }})</option>
              </select>
            </div>
            <div v-if="kind === 'sr'" class="col-md-4">
              <label class="form-label small fw-semibold" for="dGr">Mula sa Goods Receipt (optional)</label>
              <select id="dGr" v-model="form.gr" class="form-select form-select-sm" :disabled="!editable" @change="chooseGR">
                <option value="">Walang GR</option>
                <option v-if="doc?.gr && !postedGRs.some((g) => g._id === doc.gr)" :value="doc.gr">{{ doc.grNo }}</option>
                <option v-for="g in postedGRs" :key="g._id" :value="g._id">{{ g.grNo }} — {{ g.supplierName }}{{ g.invoiceRef ? ` · ${g.invoiceRef}` : "" }}</option>
              </select>
            </div>
            <div class="col-md-4">
              <label class="form-label small fw-semibold" for="dSup">Supplier *</label>
              <select id="dSup" v-model="form.supplier" class="form-select form-select-sm" :disabled="!editable || !!form.po || !!form.gr">
                <option value="">Pumili…</option>
                <option v-for="s in suppliers" :key="s._id" :value="s._id">{{ s.name }}</option>
              </select>
              <div v-if="!suppliers.length" class="form-text">Wala pang supplier — magdagdag sa tab na <router-link to="/purchasing?tab=suppliers">Suppliers</router-link>.</div>
            </div>
            <template v-if="kind === 'gr'">
              <div class="col-md-2"><label class="form-label small fw-semibold" for="dInv">Invoice / DR no.</label><input id="dInv" v-model="form.invoiceRef" class="form-control form-control-sm" maxlength="60" :disabled="!editable" /></div>
              <div class="col-md-2"><label class="form-label small fw-semibold" for="dDate">Petsa ng delivery</label><input id="dDate" v-model="form.receivedDate" type="date" class="form-control form-control-sm" :disabled="!editable" /></div>
            </template>
            <div v-if="kind === 'po'" class="col-md-3"><label class="form-label small fw-semibold" for="dExp">Inaasahang dating</label><input id="dExp" v-model="form.expectedDate" type="date" class="form-control form-control-sm" :disabled="!editable" /></div>
            <div v-if="kind === 'sr'" class="col-md-4"><label class="form-label small fw-semibold" for="dReason">Dahilan *</label><input id="dReason" v-model="form.reason" class="form-control form-control-sm" maxlength="300" :disabled="!editable" placeholder="hal. Sira ang lata, mali ang dineliver" /></div>
            <div v-if="kind !== 'sr'" class="col-12"><label class="form-label small fw-semibold" for="dNotes">Notes</label><input id="dNotes" v-model="form.notes" class="form-control form-control-sm" maxlength="300" :disabled="!editable" /></div>
          </div>
        </div>
      </div>

      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body pb-2">
          <ProductPicker v-if="editable" class="mb-2" @select="addProduct" />
          <div class="table-responsive">
            <table class="table table-sm align-middle mb-0">
              <thead class="small"><tr>
                <th>Produkto</th><th style="width: 110px;">Dami</th><th style="width: 150px;">Unit</th><th style="width: 130px;">Cost kada unit (₱)</th><th class="text-end">Halaga</th>
                <th v-if="kind === 'gr' && doc && !dirty" class="text-end">Landed / base</th>
                <th v-if="kind === 'po' && doc && doc.status !== 'DRAFT'" class="text-end">Natanggap</th>
                <th v-if="editable"></th>
              </tr></thead>
              <tbody>
                <tr v-if="!form.lines.length"><td colspan="7" class="text-center text-muted py-3 small">Wala pang produkto. Hanapin sa itaas.</td></tr>
                <tr v-for="(l, i) in form.lines" :key="l.product">
                  <td class="fw-semibold small">{{ l.name }}
                    <div v-if="unitOf(l) && Number(l.qty) > 0 && unitOf(l).factorM !== 1000" class="fw-normal text-muted">= {{ fmtM(Math.round(Number(l.qty) * unitOf(l).factorM)) }} {{ l.baseUnit }}</div>
                    <div v-if="hasExpiry(l)" class="d-flex gap-1 mt-1 fw-normal" style="min-width: 230px">
                      <input v-model.trim="l.lotNo" class="form-control form-control-sm" maxlength="40" placeholder="Lot no." :disabled="!editable" :aria-label="`Lot ng ${l.name}`" />
                      <input v-model="l.expiryDate" type="date" class="form-control form-control-sm" :disabled="!editable" :aria-label="`Expiry ng ${l.name}`" />
                    </div>
                  </td>
                  <td><input v-model="l.qty" class="form-control form-control-sm" inputmode="decimal" :disabled="!editable" :aria-label="`Dami ng ${l.name}`" /></td>
                  <td>
                    <select :value="l.unit" class="form-select form-select-sm" :disabled="!editable" :aria-label="`Unit ng ${l.name}`" @change="changeUnit(l, $event.target.value)">
                      <option v-for="u in unitsOf(l)" :key="u.code" :value="u.code">{{ u.label }}</option>
                    </select>
                  </td>
                  <td><input v-model="l.unitCost" class="form-control form-control-sm" inputmode="decimal" :disabled="!editable" :aria-label="`Cost ng ${l.name}`" /></td>
                  <td class="text-end small">{{ pesoC(lineTotal(l)) }}</td>
                  <td v-if="kind === 'gr' && doc && !dirty" class="text-end small text-muted">{{ doc.lines[i] ? `${pesoMC(doc.lines[i].landedCostMC)}/${l.baseUnit}` : "" }}</td>
                  <td v-if="kind === 'po' && doc && doc.status !== 'DRAFT'" class="text-end small">
                    {{ fmtM(doc.lines[i]?.receivedBaseM || 0) }} / {{ fmtM(doc.lines[i]?.baseQtyM || 0) }} {{ l.baseUnit }}
                  </td>
                  <td v-if="editable"><button class="btn btn-sm btn-link text-danger p-0" title="Tanggalin" @click="form.lines.splice(i, 1)"><i class="bi bi-x-lg"></i></button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div class="card-footer bg-white">
          <div class="d-flex flex-wrap justify-content-end align-items-center gap-3 small">
            <div>Subtotal: <strong>{{ pesoC(subtotal) }}</strong></div>
            <div v-if="kind === 'gr'" class="d-flex align-items-center gap-1">
              <label for="dDel">Delivery / hakot (₱)</label>
              <input id="dDel" v-model="form.deliveryCharge" class="form-control form-control-sm" style="width: 110px;" inputmode="decimal" :disabled="!editable" />
            </div>
            <div class="fs-6">Kabuuan: <strong>{{ pesoC(totalPreview) }}</strong></div>
          </div>
          <div v-if="kind === 'gr'" class="small text-muted text-end mt-1">Ang delivery charge ay hinahati sa mga produkto ayon sa halaga, at kasama sa average cost.</div>
        </div>
      </div>

      <div v-if="doc" class="small text-muted">
        Ginawa ni {{ doc.createdByName }} · {{ fmtDate(doc.createdAt) }}
        <span v-if="doc.postedAt"> · Na-post ni {{ doc.postedByName }} · {{ fmtDate(doc.postedAt) }}</span>
      </div>
      <div v-if="kind === 'po' && doc?.receipts?.length" class="card border-0 shadow-sm mt-3">
        <div class="card-body py-2">
          <h6 class="fw-bold small mb-2">Mga Goods Receipt ng PO na ito</h6>
          <div v-for="r in doc.receipts" :key="r._id" class="small">
            <router-link :to="`/purchasing/gr/${r._id}`">{{ r.grNo }}</router-link>
            <span class="badge ms-1" :class="DOC_STATUS_BADGE[r.status]">{{ r.status }}</span> · {{ pesoC(r.totalC) }}
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
