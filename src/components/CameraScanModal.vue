<script setup>
import { ref, onMounted, onBeforeUnmount } from "vue";
import AppModal from "./AppModal.vue";

// I-scan ang barcode gamit ang camera ng phone (BarcodeDetector ng browser:
// Chrome sa Android). Walang dagdag na download. Kapag hindi suportado,
// hindi ipinapakita ang button (tingnan ang cameraScanSupported).
const emit = defineEmits(["detected", "close"]);
const video = ref(null);
const err = ref("");
const starting = ref(true);
let stream = null;
let timer = null;
let stopped = false;

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code"];

onMounted(async () => {
  try {
    const supported = await window.BarcodeDetector.getSupportedFormats();
    const detector = new window.BarcodeDetector({ formats: FORMATS.filter((f) => supported.includes(f)) });
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
    if (stopped) return stop();
    video.value.srcObject = stream;
    video.value.addEventListener("playing", () => { starting.value = false; }, { once: true });
    video.value.play().catch(() => {}); // huwag hintayin: sa ilang browser, nakabitin ito hanggang makita ang page
    const tick = async () => {
      if (stopped) return;
      try {
        if (video.value.readyState < 2) throw new Error("wala pang frame");
        const codes = await detector.detect(video.value);
        const code = codes.find((c) => c.rawValue)?.rawValue;
        if (code) {
          navigator.vibrate?.(80);
          stop();
          emit("detected", code.trim());
          return;
        }
      } catch { /* susubukan ulit */ }
      timer = setTimeout(tick, 200);
    };
    tick();
  } catch (e) {
    starting.value = false;
    err.value = e?.name === "NotAllowedError"
      ? "Hindi pinayagan ang camera. Payagan ito sa settings ng browser, o i-type na lang ang barcode."
      : "Hindi mabuksan ang camera. I-type na lang ang barcode.";
  }
});

function stop() {
  stopped = true;
  clearTimeout(timer);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
onBeforeUnmount(stop);
</script>

<template>
  <AppModal title="I-scan ang barcode o QR code" icon="bi-upc-scan" @close="stop(); emit('close')">
    <div v-if="err" class="alert alert-warning small py-2 mb-0">{{ err }}</div>
    <template v-else>
      <div class="scan-box rounded-3 overflow-hidden bg-dark position-relative">
        <video ref="video" class="w-100 h-100" muted playsinline></video>
        <div class="scan-line"></div>
        <div v-if="starting" class="position-absolute top-50 start-50 translate-middle text-white small">Binubuksan ang camera…</div>
      </div>
      <p class="small text-muted mt-2 mb-0">Itapat ang barcode o QR code sa gitna. Kusa itong babasahin.</p>
    </template>
  </AppModal>
</template>

<style scoped>
.scan-box { aspect-ratio: 4 / 3; }
video { object-fit: cover; }
.scan-line { position: absolute; left: 10%; right: 10%; top: 50%; height: 2px; background: #ff3b3b; box-shadow: 0 0 8px #ff3b3b; }
</style>
