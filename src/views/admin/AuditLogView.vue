<script setup>
import { ref, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";

const rows = ref([]);
const page = ref(1);
const loading = ref(false);
const error = ref("");
const fmt = (d) => new Date(d).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" });

async function load(p = page.value) {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get("/audit-logs", { params: { page: p } });
    rows.value = data.rows;
    page.value = data.page;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
onMounted(() => load(1));
</script>

<template>
  <div>
    <div class="d-flex align-items-center mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-journal-text me-2"></i>Audit Log</h5>
      <div class="ms-auto btn-group btn-group-sm">
        <button class="btn btn-outline-secondary" :disabled="page <= 1 || loading" @click="load(page - 1)"><i class="bi bi-chevron-left"></i></button>
        <span class="btn btn-outline-secondary disabled">Page {{ page }}</span>
        <button class="btn btn-outline-secondary" :disabled="rows.length < 50 || loading" @click="load(page + 1)"><i class="bi bi-chevron-right"></i></button>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger small">{{ error }}</div>
    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-sm align-middle mb-0">
          <thead><tr><th>Oras</th><th>Sino</th><th>Aksyon</th><th>Branch</th><th>Dahilan</th></tr></thead>
          <tbody>
            <tr v-if="loading"><td colspan="5" class="text-center py-4"><span class="spinner-border spinner-border-sm"></span></td></tr>
            <tr v-else-if="!rows.length"><td colspan="5" class="text-center text-muted py-4">Wala pang record.</td></tr>
            <tr v-for="r in rows" v-else :key="r._id">
              <td class="small text-nowrap">{{ fmt(r.at) }}</td>
              <td class="small">{{ r.actorName }}</td>
              <td><code class="small">{{ r.action }}</code></td>
              <td class="small">{{ r.branchCode }}</td>
              <td class="small">{{ r.reason }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
