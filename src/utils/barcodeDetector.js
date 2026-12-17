// Barcode/QR reader para sa camera scan.
// - May built-in na reader ang browser (Chrome sa Android)? Iyon ang gamit, walang download.
// - Wala (iPhone, laptop)? zxing-wasm: dina-download lang kapag unang pinindot ang Scan
//   (mga 1 MB), mula sa sariling app (hindi sa ibang server), at naka-cache pagkatapos.

export const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code"];

// May camera ba ang browser (kailangan ng https o localhost)?
export const cameraAvailable = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

async function nativeDetector() {
  if (typeof window === "undefined" || !("BarcodeDetector" in window)) return null;
  try {
    const supported = await window.BarcodeDetector.getSupportedFormats();
    const formats = FORMATS.filter((f) => supported.includes(f));
    // Sa ilang desktop, naroon ang BarcodeDetector pero walang suportadong format
    if (!formats.includes("ean_13") || !formats.includes("qr_code")) return null;
    return new window.BarcodeDetector({ formats });
  } catch {
    return null;
  }
}

let fallback = null; // Promise<BarcodeDetector> (isang beses lang ida-download)
function wasmDetector() {
  fallback ??= (async () => {
    const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
      import("barcode-detector/ponyfill"),
      import("zxing-wasm/reader/zxing_reader.wasm?url"),
    ]);
    await prepareZXingModule({
      overrides: { locateFile: (path, prefix) => (path.endsWith(".wasm") ? wasmUrl : prefix + path) },
      fireImmediately: true,
    });
    return new BarcodeDetector({ formats: FORMATS });
  })().catch((e) => {
    fallback = null; // subukan ulit sa susunod (hal. bumalik ang internet)
    throw e;
  });
  return fallback;
}

// Ibinabalik: { detector, native: boolean }
export async function getBarcodeDetector() {
  const native = await nativeDetector();
  if (native) return { detector: native, native: true };
  return { detector: await wasmDetector(), native: false };
}
