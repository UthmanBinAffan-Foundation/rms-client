import { reactive } from "vue";
import { API_URL } from "../services/api.js";

// ============================================================================
// Litrato ng produkto. Pinaliliit DITO sa phone o computer bago i-upload:
// 160×160 (gitna ang kinukuha), WebP (o JPEG kung hindi kaya ng browser),
// karaniwang 5–10 KB lang kahit 5 MB ang orihinal. Hanggang 40 KB ang tinatanggap
// ng server. Ang URL ay hindi nagbabago kada litrato, kaya isang beses lang itong
// dina-download ng bawat device (naka-cache).
// ============================================================================
export const IMAGE_PX = 160;
const MAX_BYTES = 38 * 1024;

export const imageUrl = (imageId) => (imageId ? `${API_URL}/product-images/${imageId}` : "");

// Mga litratong hindi ma-load (hal. offline at wala pa sa cache): emoji ang ipapakita
export const brokenImages = reactive(new Set());
export const showImage = (p) => !!p?.imageId && !brokenImages.has(String(p.imageId));
export const markBroken = (p) => { if (p?.imageId) brokenImages.add(String(p.imageId)); };

const bytesOf = (dataUrl) => Math.floor((dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75);

async function decode(file) {
  if (typeof createImageBitmap === "function") {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* subukan ang <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// file → { dataUrl, bytes, type }. Throw kapag hindi litrato.
export async function shrinkImage(file) {
  if (!file || !/^image\//.test(file.type || "image/")) throw new Error("Litrato lang ang puwede.");
  let src;
  try { src = await decode(file); } catch { throw new Error("Hindi mabasa ang litrato. Subukan ang ibang file."); }
  const w = src.width, h = src.height;
  const side = Math.min(w, h);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = IMAGE_PX;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // para sa PNG na may transparent: puti (hindi itim sa JPEG)
  ctx.fillRect(0, 0, IMAGE_PX, IMAGE_PX);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, (w - side) / 2, (h - side) / 2, side, side, 0, 0, IMAGE_PX, IMAGE_PX);
  src.close?.();
  for (const q of [0.8, 0.65, 0.5, 0.35]) {
    let dataUrl = canvas.toDataURL("image/webp", q);
    if (!dataUrl.startsWith("data:image/webp")) dataUrl = canvas.toDataURL("image/jpeg", q);
    const bytes = bytesOf(dataUrl);
    if (bytes <= MAX_BYTES) return { dataUrl, bytes, type: dataUrl.slice(5, dataUrl.indexOf(";")) };
  }
  throw new Error("Hindi mapaliit ang litrato. Subukan ang ibang litrato.");
}

// Puwede bang mag-camera scan? Kailangan lang ng camera: kapag walang built-in na
// barcode reader ang browser (iPhone, laptop), may sariling reader ang app (utils/barcodeDetector.js).
export const cameraScanSupported = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
