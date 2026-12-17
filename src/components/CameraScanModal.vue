<script setup>
import { ref, onMounted, onBeforeUnmount } from "vue";
import AppModal from "./AppModal.vue";
import { cameraAvailable, getBarcodeDetector } from "../utils/barcodeDetector.js";

// I-scan ang barcode o QR gamit ang camera. Built-in na reader ng browser kung mayroon
// (Chrome sa Android); kung wala (iPhone, laptop), zxing-wasm na dina-download sa unang gamit.
const emit = defineEmits(["detected", "close"]);
const video = ref(null);
const err = ref("");
const starting = ref(true);
const status = ref("Binubuksan ang camera…");
let stream = null;
let timer = null;
let stopped = false;

onMounted(async () => {
  if (!cameraAvailable()) {
    starting.value = false;
    err.value = "Walang access sa camera sa browser na ito. Gumamit ng USB o Bluetooth barcode scanner, o i-type ang barcode sa Search bar.";
    return;
  }
  // Sabay: buksan ang camera at ihanda ang reader
  const readerP = getBarcodeDetector();
  readerP.catch(() => {}); // hawak sa ibaba
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
  } catch (e) {
    starting.value = false;
    err.value = e?.name === "NotAllowedError"
      ? "Hindi pinayagan ang camera. Payagan ito sa settings ng browser, o i-type na lang ang barcode."
      : e?.name === "NotFoundError"
        ? "Walang nakitang camera sa device na ito. Gumamit ng barcode scanner, o i-type na lang ang barcode."
        : "Hindi mabuksan ang camera. I-type na lang ang barcode.";
    return;
  }
  if (stopped) return stop();
  video.value.srcObject = stream;
  video.value.play().catch(() => {}); // huwag hintayin: sa ilang browser, nakabitin ito hanggang makita ang page

  let detector;
  try {
    status.value = "Inihahanda ang scanner…";
    ({ detector } = await readerP);
  } catch {
    stop();
    starting.value = false;
    err.value = "Hindi ma-download ang scanner (kailangan ng internet sa unang gamit). Subukan ulit, o i-type na lang ang barcode.";
    return;
  }
  if (stopped) return;
  starting.value = false;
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
        <div v-if="starting" class="position-absolute top-50 start-50 translate-middle text-white small text-center"><span class="spinner-border spinner-border-sm me-1"></span>{{ status }}</div>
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
