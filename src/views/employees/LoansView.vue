<script setup>
import { ref } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth.js";
import LoansPanel from "../../components/employees/LoansPanel.vue";

const auth = useAuthStore();
const route = useRoute();
const panel = ref(null);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-cash-coin me-2"></i>Loans &amp; Advances</h5>
      <span class="badge text-bg-light border"><i class="bi bi-geo-alt me-1"></i>{{ auth.activeBranch?.name }}</span>
      <button class="btn btn-primary btn-sm ms-auto" @click="panel.add()"><i class="bi bi-plus-lg me-1"></i>Bagong Bale</button>
    </div>
    <LoansPanel ref="panel" :initial="String(route.query.employee || '')" />
  </div>
</template>
