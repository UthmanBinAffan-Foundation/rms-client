<script setup>
import { ref, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { pesoC } from "../../utils/qty.js";
import { SALE_STATUS } from "../../utils/labels.js";
import AppModal from "../AppModal.vue";
import SaleDetailModal from "../SaleDetailModal.vue";

// Order history: mga benta sa customer (pinakabago muna). I-click para makita ang resibo.
const props = defineProps({ customerId: { type: String, required: true }, customerName: { type: String, default: "" } });
const emit = defineEmits(["close", "changed"]);

const rows = ref([]);
const total = ref(0);
const totals = ref(null);
const page = ref(1);
const loading = ref(false);
const err = ref("");
const saleId = ref("");

const fmtDate = (d) => (d ? new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" }) : "—");

async function load(more = false) {
  loading.value = true;
  err.value = "";
  try {
    page.value = more ? page.value + 1 : 1;
    const { data } = await api.get("/sales", { params: { customer: props.customerId, page: page.value, limit: 30 } });
    rows.value = more ? [...rows.value, ...data.rows] : data.rows;
    total.value = data.total;
    totals.value = data.totals;
  } catch (e) {
    err.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
function onSaleChanged() {
  load();
  emit("changed");
}
onMounted(() => load());
</script>

<template>
  <AppModal v-if="!saleId" :title="`Order history — ${customerName}`" icon="bi-receipt" size="modal-lg" @close="emit('close')">
    <div v-if="totals && rows.length" class="d-flex flex-wrap gap-3 small mb-2">
      <div>Mga benta: <strong>{{ totals.count }}</strong></div>
      <div>Kabuuan (net): <strong>{{ pesoC(totals.netC) }}</strong></div>
    </div>
    <div v-if="err" class="alert alert-danger small py-2">{{ err }}</div>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="text-muted"><tr><th>Petsa</th><th>Resibo</th><th class="text-end">Items</th><th class="text-end">Total</th><th class="text-end">Inutang</th><th>Status</th></tr></thead>
        <tbody>
          <tr v-if="loading && !rows.length"><td colspan="6" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
          <tr v-else-if="!rows.length"><td colspan="6" class="text-center text-muted py-4">Wala pang benta sa customer na ito.</td></tr>
          <tr v-for="r in rows" :key="r._id" role="button" tabindex="0" :aria-label="`Buksan ang resibo ${r.saleNo}`" @click="saleId = r._id" @keydown.enter="saleId = r._id">
            <td class="text-nowrap">{{ fmtDate(r.soldAt) }}</td>
            <td class="fw-semibold">{{ r.saleNo }}<div class="text-muted fw-normal text-truncate" style="max-width: 14rem">{{ r.cashierName }}</div></td>
            <td class="text-end">{{ r.itemCount }}</td>
            <td class="text-end">{{ pesoC(r.totalC) }}</td>
            <td class="text-end" :class="r.creditC ? 'text-danger' : 'text-muted'">{{ r.creditC ? pesoC(r.creditC) : "—" }}</td>
            <td><span class="badge" :class="SALE_STATUS[r.status]?.[1]">{{ SALE_STATUS[r.status]?.[0] || r.status }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="rows.length < total" class="text-center mt-2">
      <button class="btn btn-outline-secondary btn-sm" :disabled="loading" @click="load(true)">Mag-load pa ({{ total - rows.length }})</button>
    </div>
    <div class="small text-muted mt-2">Mga benta sa branch na ito. I-click ang benta para makita ang resibo.</div>
    <template #footer>
      <button class="btn btn-light btn-sm" @click="emit('close')">Isara</button>
    </template>
  </AppModal>
  <SaleDetailModal v-else :sale-id="saleId" @close="saleId = ''" @changed="onSaleChanged" />
</template>
