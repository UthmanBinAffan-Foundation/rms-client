<script setup>
import { computed } from "vue";
import { pesoC, fmtM } from "../utils/qty.js";
import { PAYMENT_LABELS } from "../utils/labels.js";

// Resibo (58mm / 80mm). Ipi-print gamit ang printReceipt() — ito lang ang lalabas sa papel.
const props = defineProps({ sale: { type: Object, required: true }, receipt: { type: Object, required: true }, reprint: { type: Boolean, default: false } });
const money = (c) => pesoC(c).replace("₱", "");
const when = computed(() => new Date(props.sale.soldAt).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "short", timeStyle: "short" }));
const width = computed(() => (props.receipt.width === 80 ? "80mm" : "58mm"));
</script>

<template>
  <div class="receipt-paper" :style="{ width }">
    <div class="text-center">
      <div class="fw-bold">{{ receipt.businessName }}</div>
      <div>{{ receipt.branchName }}</div>
      <div v-if="receipt.address">{{ receipt.address }}</div>
      <div v-if="receipt.contactNumber">{{ receipt.contactNumber }}</div>
      <div v-if="receipt.header" class="pre">{{ receipt.header }}</div>
    </div>
    <div class="rule"></div>
    <div class="d-flex flex-wrap justify-content-between column-gap-2"><span>{{ sale.saleNo }}</span><span>{{ when }}</span></div>
    <div>Cashier: {{ sale.cashierName }}</div>
    <div v-if="sale.offline && !sale._id" class="text-center fw-bold">*** OFFLINE — pansamantalang no. ***</div>
    <div v-if="sale.customerName">Customer: {{ sale.customerName }}</div>
    <div v-if="reprint" class="text-center fw-bold">*** REPRINT ***</div>
    <div v-if="sale.status === 'VOIDED'" class="text-center fw-bold">*** VOIDED ***</div>
    <div class="rule"></div>
    <div v-for="(l, i) in sale.lines" :key="i" class="mb-1">
      <div>{{ l.nameSnapshot }}</div>
      <div class="d-flex justify-content-between">
        <span>{{ fmtM(l.qtyM) }} {{ l.unitCode }} × {{ money(l.priceC) }}<span v-if="l.wholesale"> (W)</span></span>
        <span>{{ money(l.grossC) }}</span>
      </div>
      <div v-if="l.discountC" class="d-flex justify-content-between"><span>&nbsp;&nbsp;Less</span><span>-{{ money(l.discountC) }}</span></div>
    </div>
    <div class="rule"></div>
    <div v-if="sale.discountC || sale.lineDiscountC" class="d-flex justify-content-between"><span>Subtotal</span><span>{{ money(sale.grossC) }}</span></div>
    <div v-if="sale.lineDiscountC + sale.discountC" class="d-flex justify-content-between"><span>Discount</span><span>-{{ money(sale.lineDiscountC + sale.discountC) }}</span></div>
    <div class="d-flex justify-content-between fw-bold big"><span>TOTAL</span><span>{{ money(sale.totalC) }}</span></div>
    <div v-for="(p, i) in sale.payments" :key="'p' + i" class="d-flex justify-content-between">
      <span>{{ PAYMENT_LABELS[p.method] || p.method }}<span v-if="p.reference"> #{{ p.reference }}</span></span>
      <span>{{ money(p.tenderedC || p.amountC) }}</span>
    </div>
    <div v-if="sale.changeC" class="d-flex justify-content-between fw-bold"><span>SUKLI</span><span>{{ money(sale.changeC) }}</span></div>
    <template v-if="sale.creditC">
      <div class="rule"></div>
      <div class="text-center">Utang: {{ money(sale.creditC) }}</div>
      <div class="mt-3">Pirma: ______________________</div>
    </template>
    <template v-if="sale.refunds?.length">
      <div class="rule"></div>
      <div v-for="r in sale.refunds" :key="r.refundNo" class="d-flex justify-content-between"><span>Refund {{ r.refundNo }}</span><span>-{{ money(r.amountC) }}</span></div>
    </template>
    <div class="rule"></div>
    <div class="text-center">{{ sale.lines.length }} item(s)</div>
    <div v-if="receipt.footer" class="text-center pre">{{ receipt.footer }}</div>
    <div class="text-center small-note">Hindi ito opisyal na resibo (not an official receipt).</div>
  </div>
</template>

<style scoped>
.receipt-paper { font-family: "Courier New", monospace; font-size: 12px; line-height: 1.25; background: #fff; color: #000; padding: 6px 8px; margin: 0 auto; }
.rule { border-top: 1px dashed #000; margin: 4px 0; }
.big { font-size: 14px; }
.pre { white-space: pre-line; }
.small-note { font-size: 10px; margin-top: 4px; }
</style>
