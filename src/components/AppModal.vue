<script setup>
import { ref, onMounted } from "vue";
// Simpleng Bootstrap modal na kinokontrol ng v-if (gaya ng pattern sa Laundry)
defineProps({
  title: { type: String, default: "" },
  icon: { type: String, default: "" },
  size: { type: String, default: "" }, // "", "modal-lg", "modal-xl"
});
const emit = defineEmits(["close"]);
// I-focus ang modal pagbukas (para gumana ang Esc), maliban kung may naka-focus nang field sa loob
const root = ref(null);
onMounted(() => { if (root.value && !root.value.contains(document.activeElement)) root.value.focus({ preventScroll: true }); });
</script>

<template>
  <div ref="root" class="modal fade show d-block" tabindex="-1" style="background: rgba(0,0,0,0.5);" @keydown.esc="emit('close')">
    <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable" :class="size">
      <div class="modal-content border-0 rounded-4 shadow-lg">
        <div class="modal-header bg-light border-bottom-0 py-2 px-3">
          <h6 class="modal-title fw-bold text-primary text-break" style="min-width: 0">
            <i v-if="icon" :class="['bi', icon, 'me-2']"></i>{{ title }}
          </h6>
          <button type="button" class="btn-close small" aria-label="Isara" @click="emit('close')"></button>
        </div>
        <div class="modal-body px-3 py-3">
          <slot />
        </div>
        <div v-if="$slots.footer" class="modal-footer border-top-0 pt-0 px-3 pb-3">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </div>
</template>
