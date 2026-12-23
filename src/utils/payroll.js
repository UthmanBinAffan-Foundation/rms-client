import { pesoC } from "./qty.js";
import { printElement } from "./print.js";

// Mga label at pag-print para sa Employees, Attendance, Salary Table at Loans
export const ATT_STATUS = {
  PRESENT: ["Present", "success"], LATE: ["Late", "warning"], HALFDAY: ["Half day", "info"],
  OT: ["OT", "primary"], ABSENT: ["Absent", "danger"], RESTDAY: ["Rest day", "secondary"],
};
export const PAY_FREQ = { WEEKLY: "Lingguhan", SEMI_MONTHLY: "Kinsenas (15/30)", MONTHLY: "Buwanan" };
export const LOAN_KIND = { LOAN: ["Bale", "text-bg-primary"], CASH_ADVANCE: ["Cash Advance", "text-bg-info"] };
export const SOURCE_LABEL = { DRAWER: "Drawer", OWNER: "Owner", PAYSLIP: "Kinaltas sa sahod" };
export const attLabel = (a) => `${ATT_STATUS[a.status]?.[0] || a.status}${a.otHours ? ` ${a.otHours}h` : ""}`;
export const rateLabel = (e) => (e.rateType === "MONTHLY" ? `${pesoC(e.monthlyRateC)}/buwan` : `${pesoC(e.dailyRateC)}/araw`);

// Piso mula sa input → centavos (display lang; ang server ang nagkukuwenta ng totoo)
export const toCents = (v) => Math.round(Number(v || 0) * 100);
// Centavos → laman ng input (blanko kapag 0)
export const centsInput = (c) => (c ? String(c / 100) : "");

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function printPayslip(p, { businessName = "", employee = {} } = {}) {
  const line = (label, c, neg) => (c ? `<tr><td>${esc(label)}</td><td class="text-end">${neg ? "−" : ""}${esc(pesoC(c))}</td></tr>` : "");
  const rows = p.entries.map((e) => `<tr><td>${esc(e.day)}</td><td>${esc(attLabel(e))}</td><td class="text-end">${esc(pesoC(e.basePayC))}</td><td class="text-end">${e.adjustmentC ? esc(pesoC(e.adjustmentC)) : ""}</td><td>${esc(e.remarks)}</td></tr>`).join("");
  const el = document.createElement("div");
  el.className = "small text-dark";
  el.innerHTML = `
    <h5 class="mb-0">${esc(businessName)}</h5>
    <div class="mb-2">${p.kind === "DAILY" ? `SAHOD · ${esc(p.from)}` : `PAYSLIP · ${esc(p.from)} hanggang ${esc(p.to)}`}</div>
    <p><strong>${esc(p.employeeName)}</strong>${employee.position ? ` · ${esc(employee.position)}` : ""}<br>${esc(rateLabel(employee))}</p>
    <table class="table table-sm no-stripe"><thead><tr><th>Petsa</th><th>Status</th><th class="text-end">Sahod</th><th class="text-end">Adjustment</th><th>Remarks</th></tr></thead><tbody>${rows}</tbody></table>
    <table class="table table-sm no-stripe"><tbody>
      ${line("Sahod", p.totalBasePayC - p.totalOtPayC)}${line("Overtime (OT)", p.totalOtPayC)}${line("Adjustments", p.totalAdjustmentsC)}${line("Meal allowance", p.mealAllowanceC)}
      ${line(`Allowance ${p.otherAllowanceRemarks || ""}`, p.otherAllowanceC)}${line(`Bonus ${p.bonusRemarks || ""}`, p.bonusC)}${line("Cash advance (bale)", p.cashAdvanceC)}
      ${line("SSS", p.sssC, true)}${line("PhilHealth", p.philhealthC, true)}${line("Pag-IBIG", p.pagibigC, true)}${line("Kaltas sa bale", p.loanDeductionC, true)}${line(`Ibang bawas ${p.otherDeductionRemarks || ""}`, p.otherDeductionC, true)}
      <tr class="fw-bold fs-6"><td>NET</td><td class="text-end">${esc(pesoC(p.netPayC))}</td></tr>
    </tbody></table>
    <p>${p.paid ? `Bayad: ${esc(p.paidDay)}` : "Hindi pa bayad"}</p>
    <p style="margin-top:40px">______________________<br>Pirma ng empleyado</p>`;
  printElement(el, "A4");
}
