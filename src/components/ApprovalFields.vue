<script setup>
// Admin PIN (para sa cashier): username ng admin + PIN.
// Gamit: v-model:username="approval.username" v-model:pin="approval.pin"
// (hiwalay na field, para puwedeng const reactive ang approval sa magulang)
const username = defineModel("username", { type: String, default: "" });
const pin = defineModel("pin", { type: String, default: "" });
defineProps({ label: { type: String, default: "Kailangan ng Admin PIN" } });
</script>

<template>
  <div class="border border-warning-subtle bg-warning-subtle rounded-3 p-2">
    <div class="small fw-semibold mb-1"><i class="bi bi-shield-lock me-1"></i>{{ label }}</div>
    <div class="row g-2">
      <div class="col-6">
        <input v-model.trim="username" class="form-control form-control-sm" placeholder="Admin username" aria-label="Admin username" autocomplete="off" />
      </div>
      <div class="col-6">
        <input v-model.trim="pin" class="form-control form-control-sm" type="password" inputmode="numeric" maxlength="6" placeholder="PIN" aria-label="Admin PIN" autocomplete="off" />
      </div>
    </div>
  </div>
</template>
