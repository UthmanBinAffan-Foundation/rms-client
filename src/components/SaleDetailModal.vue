<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../services/api.js";
import { useAuthStore } from "../stores/auth.js";
import { pesoC, fmtM } from "../utils/qty.js";
import { PAYMENT_LABELS, SALE_STATUS } from "../utils/labels.js";
import { printSaleReceipt, usesRawBT } from "../utils/printer.js";
import AppModal from "./AppModal.vue";
import ApprovalFields from "./ApprovalFields.vue";
import ReceiptPaper from "./ReceiptPaper.vue";

// Detalye ng isang benta: resibo (reprint), edit, void, refund.
// Ang cashier ay kailangan ng Admin PIN sa edit, void at refund.
// Edit: bubuksan sa POS ang laman ng benta; pag-save, iv-void ang luma at gagawa ng bago (sabay).
const props = defineProps({ saleId: { type: String, required: true } });
const emit = defineEmits(["close", "changed"]);
const auth = useAuthStore();
const router = useRouter();
const canEdit = ref(false);

const sale = ref(null);
const receipt = ref(null);
const err = ref("");
const mode = ref("view"); // view | void | refund
const busy = ref(false);
const actionErr = ref("");
const notice = ref("");
const reprinted = ref(false);
const receiptEl = ref(null);
const approval = reactive({ username: "", pin: "" });
const voidForm = reactive({ reason: "" });
const refundForm = reactive({ reason: "", method: "CASH", reference: "", lines: [] });

const fmtDate = (d) => new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });
const remaining = (l) => l.qtyM - (l.refundedQtyM || 0);
const canVoid = computed(() => sale.value?.status === "COMPLETED");
const canRefund = computed(() => ["COMPLETED", "PARTIALLY_REFUNDED"].includes(sale.value?.status));
const refundMethods = computed(() => [
  ...(sale.value?.creditC ? ["CREDIT"] : []),
  "CASH", ...(auth.settings.enabledPaymentMethods || []).filter((m) => m !== "CASH" && m !== "CREDIT"),
]);
const refundPreviewC = computed(() => {
  if (!sale.value) return 0;
  return refundForm.lines.reduce((a, r) => {
    const l = sale.value.lines[r.index];
    const q = Math.round((Number(r.qty) || 0) * 1000);
    if (!q) return a;
    return a + (q === remaining(l) ? l.netTotalC - (l.refundedC || 0) : Math.round((l.netTotalC * q) / l.qtyM));
  }, 0);
});

async function load() {
  err.value = "";
  try {
    const { data } = await api.get(`/sales/${props.saleId}`);
    sale.value = data.sale;
    receipt.value = data.receipt;
    canEdit.value = !!data.canEdit;
  } catch (e) {
    err.value = errMsg(e);
  }
}

async function reprint(pdf = false) {
  try {
    const { data } = await api.post(`/sales/${props.saleId}/reprint`);
    sale.value = data.sale;
    reprinted.value = true;
    // RawBT (Android) o browser print; walang cash drawer sa reprint
    setTimeout(() => printSaleReceipt(auth, { el: receiptEl.value?.$el, sale: sale.value, receipt: receipt.value, reprint: true, pdf }), 50);
  } catch (e) {
    actionErr.value = errMsg(e);
  }
}

function startEdit() {
  emit("close");
  router.push({ path: "/pos", query: { edit: sale.value._id } });
}

function startRefund() {
  refundForm.lines = sale.value.lines.map((l, index) => ({ index, qty: "", restock: true })).filter((r) => remaining(sale.value.lines[r.index]) > 0);
  refundForm.reason = "";
  refundForm.method = sale.value.creditC ? "CREDIT" : "CASH";
  refundForm.reference = "";
  actionErr.value = "";
  mode.value = "refund";
}

async function doVoid() {
  busy.value = true;
  actionErr.value = "";
  try {
    const { data } = await api.post(`/sales/${props.saleId}/void`, { reason: voidForm.reason, ...(auth.isAdmin ? {} : { approval: { ...approval } }) });
    sale.value = data.sale;
    canEdit.value = false;
    mode.value = "view";
    notice.value = "Na-void ang benta. Naibalik ang stock at ang bayad.";
    emit("changed");
  } catch (e) {
    actionErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}

async function doRefund() {
  busy.value = true;
  actionErr.value = "";
  try {
    const lines = refundForm.lines.filter((r) => Number(r.qty) > 0).map((r) => ({ index: r.index, qty: r.qty, restock: r.restock }));
    const { data } = await api.post(`/sales/${props.saleId}/refund`, {
      lines, reason: refundForm.reason, method: refundForm.method, reference: refundForm.reference,
      ...(auth.isAdmin ? {} : { approval: { ...approval } }),
    });
    sale.value = data.sale;
    canEdit.value = false;
    mode.value = "view";
    notice.value = `Refund ${data.refundNo}: ${pesoC(data.amountC)} — ibigay sa customer.`;
    emit("changed");
  } catch (e) {
    actionErr.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <AppModal :title="sale ? `Benta ${sale.saleNo}` : 'Benta'" icon="bi-receipt" size="modal-lg" @close="emit('close')">
    <div v-if="err" class="alert alert-danger">{{ err }}</div>
    <div v-else-if="!sale" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm"></span></div>
    <template v-else>
      <div v-if="notice" class="alert alert-success small py-2">{{ notice }}</div>

      <div v-if="mode === 'view'" class="row g-3">
        <div class="col-md-7">
          <div class="d-flex flex-wrap gap-2 align-items-center mb-2">
            <span class="badge" :class="SALE_STATUS[sale.status]?.[1]">{{ SALE_STATUS[sale.status]?.[0] || sale.status }}</span>
            <span class="small text-muted">{{ fmtDate(sale.soldAt) }} · {{ sale.cashierName }}</span>
            <router-link v-if="sale.customer" :to="`/customers/${sale.customer}`" class="small"><i class="bi bi-person me-1"></i>{{ sale.customerName }}</router-link>
          </div>
          <table class="table table-sm small">
            <thead class="text-muted"><tr><th>Item</th><th class="text-end">Dami</th><th class="text-end">Halaga</th></tr></thead>
            <tbody>
              <tr v-for="(l, i) in sale.lines" :key="i">
                <td>{{ l.nameSnapshot }}<div v-if="l.refundedQtyM" class="text-warning-emphasis">Na-refund: {{ fmtM(l.refundedQtyM) }} {{ l.unitCode }}</div></td>
                <td class="text-end text-nowrap">{{ fmtM(l.qtyM) }} {{ l.unitCode }}</td>
                <td class="text-end">{{ pesoC(l.netTotalC) }}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr><th colspan="2">Total</th><th class="text-end">{{ pesoC(sale.totalC) }}</th></tr>
              <tr v-for="(p, i) in sale.payments" :key="i"><td colspan="2" class="text-muted">{{ PAYMENT_LABELS[p.method] || p.method }}<span v-if="p.reference"> #{{ p.reference }}</span></td><td class="text-end">{{ pesoC(p.amountC) }}</td></tr>
            </tfoot>
          </table>
          <div v-if="sale.creditApprovedByName" class="small text-muted">Utang na lampas sa limit — approved ni {{ sale.creditApprovedByName }}</div>
          <div v-if="sale.discountApprovedByName" class="small text-muted">Discount approved ni {{ sale.discountApprovedByName }}</div>
          <div v-if="sale.replacesSaleNo" class="alert alert-info small py-2">
            <i class="bi bi-pencil-square me-1"></i>Inedit na bersyon ng <strong>{{ sale.replacesSaleNo }}</strong> (na-void na ang luma).
          </div>
          <div v-if="sale.status === 'VOIDED'" class="alert alert-danger small py-2">
            <template v-if="sale.replacedBySaleNo"><i class="bi bi-pencil-square me-1"></i>Inedit — ang tamang benta ay <strong>{{ sale.replacedBySaleNo }}</strong>.<br /></template>
            Na-void ni {{ sale.voidedByName }}<span v-if="sale.voidApprovedByName"> (approved: {{ sale.voidApprovedByName }})</span> — {{ sale.voidReason }}
          </div>
          <div v-else-if="canVoid && !canEdit && !sale.offline" class="small text-muted mb-2">
            <i class="bi bi-info-circle me-1"></i>Sarado na ang shift ng bentang ito kaya hindi na ito ma-edit o ma-void. Refund na lang ang puwede.
          </div>
          <div v-for="r in sale.refunds" :key="r.refundNo" class="alert alert-warning small py-2 mb-2">
            <strong>{{ r.refundNo }}</strong> · {{ pesoC(r.amountC) }} ({{ PAYMENT_LABELS[r.method] || r.method }}) · {{ r.byName }}<span v-if="r.approvedByName"> / approved: {{ r.approvedByName }}</span> — {{ r.reason }}
          </div>
          <div v-if="actionErr" class="alert alert-danger small py-2">{{ actionErr }}</div>
        </div>
        <div class="col-md-5">
          <div class="border rounded-3 bg-light py-2" style="max-height: 50vh; overflow-y: auto">
            <ReceiptPaper ref="receiptEl" :sale="sale" :receipt="receipt" :reprint="reprinted || sale.reprintCount > 0" />
          </div>
        </div>
      </div>

      <!-- Void -->
      <form v-else-if="mode === 'void'" @submit.prevent="doVoid">
        <div class="alert alert-danger small">
          I-vo-void ang buong benta na <strong>{{ pesoC(sale.totalC) }}</strong>: ibabalik ang lahat ng item sa stock at
          ibabawas ang bayad sa shift. Para lang ito sa benta sa bukas na shift; kung hindi, refund ang gamitin.
        </div>
        <label class="form-label small fw-semibold" for="voidReason">Dahilan</label>
        <input id="voidReason" v-model.trim="voidForm.reason" class="form-control form-control-sm mb-3" placeholder="hal. Maling item na-punch" />
        <ApprovalFields v-if="!auth.isAdmin" v-model:username="approval.username" v-model:pin="approval.pin" />
        <div v-if="actionErr" class="alert alert-danger small py-2 mt-3 mb-0">{{ actionErr }}</div>
      </form>

      <!-- Refund -->
      <form v-else @submit.prevent="doRefund">
        <table class="table table-sm small align-middle">
          <thead class="text-muted"><tr><th>Item</th><th class="text-end">Pwede pa</th><th style="width: 110px">Ire-refund</th><th class="text-center">Ibalik sa stock</th></tr></thead>
          <tbody>
            <tr v-for="r in refundForm.lines" :key="r.index">
              <td>{{ sale.lines[r.index].nameSnapshot }}</td>
              <td class="text-end text-nowrap">{{ fmtM(remaining(sale.lines[r.index])) }} {{ sale.lines[r.index].unitCode }}</td>
              <td><input v-model="r.qty" type="number" min="0" step="0.001" class="form-control form-control-sm" :aria-label="`Ire-refund na ${sale.lines[r.index].nameSnapshot}`" /></td>
              <td class="text-center"><input v-model="r.restock" class="form-check-input" type="checkbox" :aria-label="`Ibalik sa stock ang ${sale.lines[r.index].nameSnapshot}`" /></td>
            </tr>
          </tbody>
        </table>
        <div class="small text-muted mb-2">Alisin ang check sa "Ibalik sa stock" kapag sira o hindi na maibebenta.</div>
        <div class="row g-2 mb-3">
          <div class="col-md-6">
            <label class="form-label small fw-semibold" for="refReason">Dahilan</label>
            <input id="refReason" v-model.trim="refundForm.reason" class="form-control form-control-sm" placeholder="hal. Sira ang pakete" />
          </div>
          <div class="col-md-3">
            <label class="form-label small fw-semibold" for="refMethod">Ibabalik sa</label>
            <select id="refMethod" v-model="refundForm.method" class="form-select form-select-sm">
              <option v-for="m in refundMethods" :key="m" :value="m">{{ PAYMENT_LABELS[m] || m }}</option>
            </select>
          </div>
          <div v-if="refundForm.method !== 'CASH' && refundForm.method !== 'CREDIT'" class="col-md-3">
            <label class="form-label small fw-semibold" for="refRef">Reference no.</label>
            <input id="refRef" v-model.trim="refundForm.reference" class="form-control form-control-sm" />
          </div>
        </div>
        <div class="fs-5 mb-3">Halaga ng refund: <strong>{{ pesoC(refundPreviewC) }}</strong></div>
        <ApprovalFields v-if="!auth.isAdmin" v-model:username="approval.username" v-model:pin="approval.pin" />
        <div v-if="actionErr" class="alert alert-danger small py-2 mt-3 mb-0">{{ actionErr }}</div>
      </form>
    </template>

    <template #footer>
      <template v-if="sale && mode === 'view'">
        <button v-if="canEdit" class="btn btn-outline-primary btn-sm" title="Itama ang mali sa benta (produkto, dami, customer, bayad)" @click="startEdit"><i class="bi bi-pencil-square me-1"></i>Edit</button>
        <button v-if="canVoid" class="btn btn-outline-danger btn-sm me-auto" @click="mode = 'void'; actionErr = ''; voidForm.reason = ''"><i class="bi bi-x-octagon me-1"></i>Void</button>
        <button v-if="canRefund" class="btn btn-outline-warning btn-sm" :class="{ 'me-auto': !canVoid }" @click="startRefund"><i class="bi bi-arrow-counterclockwise me-1"></i>Refund</button>
        <button v-if="usesRawBT(auth)" class="btn btn-outline-secondary btn-sm" title="Browser print / Save as PDF" @click="reprint(true)"><i class="bi bi-file-earmark-pdf me-1"></i>PDF</button>
        <button class="btn btn-outline-primary btn-sm" @click="reprint()"><i class="bi bi-printer me-1"></i>Reprint<span v-if="usesRawBT(auth)" class="small"> (RawBT)</span></button>
        <button class="btn btn-light btn-sm" @click="emit('close')">Isara</button>
      </template>
      <template v-else-if="sale">
        <button class="btn btn-light btn-sm" @click="mode = 'view'">Bumalik</button>
        <button v-if="mode === 'void'" class="btn btn-danger btn-sm" :disabled="busy" @click="doVoid">
          <span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-void ang benta
        </button>
        <button v-else class="btn btn-warning btn-sm" :disabled="busy || refundPreviewC <= 0" @click="doRefund">
          <span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-refund ang {{ pesoC(refundPreviewC) }}
        </button>
      </template>
    </template>
  </AppModal>
</template>
