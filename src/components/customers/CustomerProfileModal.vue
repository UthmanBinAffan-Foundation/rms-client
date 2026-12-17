<script setup>
import { ref, reactive, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { pesoC } from "../../utils/qty.js";
import AppModal from "../AppModal.vue";

// Profile ng customer: tingnan at i-edit (pangalan, contact, address, credit limit, remarks)
const props = defineProps({ customerId: { type: String, required: true } });
const emit = defineEmits(["close", "saved"]);
const auth = useAuthStore();
const isAdmin = auth.can("customers.credit.manage");

const c = ref(null);
const form = reactive({ name: "", phone: "", address: "", creditLimit: "", notes: "" });
const err = ref("");
const busy = ref(false);

onMounted(async () => {
  try {
    c.value = (await api.get(`/customers/${props.customerId}`)).data;
    Object.assign(form, { name: c.value.name, phone: c.value.phone || "", address: c.value.address || "", notes: c.value.notes || "", creditLimit: c.value.creditLimitC / 100 });
  } catch (e) {
    err.value = errMsg(e);
  }
});

async function save() {
  busy.value = true;
  err.value = "";
  try {
    const body = { name: form.name, phone: form.phone, address: form.address, notes: form.notes };
    if (isAdmin) body.creditLimit = form.creditLimit || 0;
    const { data } = await api.patch(`/customers/${props.customerId}`, body);
    emit("saved", data);
  } catch (e) {
    err.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AppModal title="Profile ng customer" icon="bi-person-vcard" @close="emit('close')">
    <div v-if="!c && !err" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></div>
    <form v-if="c" id="cpForm" @submit.prevent="save">
      <div class="d-flex flex-wrap gap-3 small mb-3 p-2 rounded-3 bg-body-tertiary">
        <div>Utang ngayon: <strong :class="c.balanceC > 0 ? 'text-danger' : 'text-success'">{{ pesoC(c.balanceC) }}</strong></div>
        <div v-if="c.creditLimitC">Pwede pang utangin: <strong>{{ pesoC(Math.max(0, c.creditLimitC - c.balanceC)) }}</strong></div>
        <span v-if="!c.active" class="badge text-bg-secondary align-self-center">Na-delete</span>
      </div>
      <div class="mb-2"><label class="form-label small fw-semibold" for="cpName">Pangalan</label><input id="cpName" v-model.trim="form.name" class="form-control form-control-sm" /></div>
      <div class="row g-2 mb-2">
        <div class="col-6"><label class="form-label small fw-semibold" for="cpPhone">Contact number</label><input id="cpPhone" v-model.trim="form.phone" class="form-control form-control-sm" inputmode="tel" /></div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="cpLimit">Credit limit (₱)</label>
          <input v-if="isAdmin" id="cpLimit" v-model="form.creditLimit" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0 = bawal mag-utang" />
          <div v-else id="cpLimit" class="form-control form-control-sm bg-body-tertiary">{{ c.creditLimitC ? pesoC(c.creditLimitC) : "Bawal mag-utang" }}</div>
        </div>
      </div>
      <div class="mb-2"><label class="form-label small fw-semibold" for="cpAddr">Address</label><input id="cpAddr" v-model.trim="form.address" class="form-control form-control-sm" /></div>
      <div class="mb-2"><label class="form-label small fw-semibold" for="cpNotes">Remarks</label><textarea id="cpNotes" v-model.trim="form.notes" rows="2" class="form-control form-control-sm" placeholder="hal. Tuwing kinsenas nagbabayad"></textarea></div>
      <div v-if="!isAdmin" class="small text-muted">Ang admin lang ang nakakapagpalit ng credit limit.</div>
    </form>
    <div v-if="err" class="alert alert-danger small py-2 mt-2 mb-0">{{ err }}</div>
    <template #footer>
      <button class="btn btn-light btn-sm" @click="emit('close')">Isara</button>
      <button v-if="c" class="btn btn-primary btn-sm" type="submit" form="cpForm" :disabled="busy">
        <span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-save
      </button>
    </template>
  </AppModal>
</template>
