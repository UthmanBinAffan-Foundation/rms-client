<script setup>
import { ref, watch } from "vue";
import api, { errMsg } from "../services/api.js";
import { pesoC } from "../utils/qty.js";

// Pumili o gumawa ng customer (pangalan o phone). v-model = customer object o null.
const model = defineModel({ type: Object, default: null });
const q = ref("");
const results = ref([]);
const open = ref(false);
const creating = ref(false);
const err = ref("");
let timer;

watch(q, (v) => {
  clearTimeout(timer);
  if (!v.trim()) { results.value = []; open.value = false; return; }
  timer = setTimeout(async () => {
    const { data } = await api.get("/customers", { params: { search: v.trim(), limit: 8 } });
    results.value = data.rows;
    open.value = true;
  }, 200);
});

function pick(c) {
  model.value = c;
  q.value = "";
  open.value = false;
}
async function createNew() {
  creating.value = true;
  err.value = "";
  try {
    const { data } = await api.post("/customers", { name: q.value.trim() });
    pick(data);
  } catch (e) {
    err.value = errMsg(e);
  } finally {
    creating.value = false;
  }
}
const onBlur = () => setTimeout(() => (open.value = false), 150);
</script>

<template>
  <div class="position-relative">
    <div v-if="model" class="d-flex align-items-center gap-2 border rounded-3 px-2 py-1 bg-light">
      <i class="bi bi-person-circle text-primary"></i>
      <div class="flex-grow-1 small">
        <div class="fw-semibold">{{ model.name }}</div>
        <div class="text-muted">
          Utang: <span :class="model.balanceC > 0 ? 'text-danger fw-semibold' : ''">{{ pesoC(model.balanceC) }}</span>
          · Limit: {{ model.creditLimitC ? pesoC(model.creditLimitC) : "wala" }}
        </div>
      </div>
      <button type="button" class="btn btn-link btn-sm text-muted p-0" aria-label="Alisin ang customer" @click="model = null"><i class="bi bi-x-lg"></i></button>
    </div>
    <template v-else>
      <div class="input-group input-group-sm">
        <span class="input-group-text"><i class="bi bi-person"></i></span>
        <input v-model="q" class="form-control" placeholder="Customer (walk-in kung blangko)" aria-label="Hanapin ang customer" autocomplete="off" @blur="onBlur" />
      </div>
      <div v-if="open" class="list-group position-absolute w-100 shadow-sm" style="z-index: 1060">
        <button v-for="c in results" :key="c._id" type="button" class="list-group-item list-group-item-action small py-1 d-flex justify-content-between" @mousedown.prevent="pick(c)">
          <span><span class="fw-semibold">{{ c.name }}</span> <span class="text-muted">{{ c.phone }}</span></span>
          <span :class="c.balanceC > 0 ? 'text-danger' : 'text-muted'">{{ pesoC(c.balanceC) }}</span>
        </button>
        <button type="button" class="list-group-item list-group-item-action small py-1 text-primary" :disabled="creating" @mousedown.prevent="createNew">
          <i class="bi bi-plus-lg me-1"></i>Gumawa ng bagong customer: <strong>{{ q.trim() }}</strong>
        </button>
      </div>
      <div v-if="err" class="small text-danger mt-1">{{ err }}</div>
    </template>
  </div>
</template>
