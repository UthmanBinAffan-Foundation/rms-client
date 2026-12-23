// ============================================================================
// In-app guide content (basehan: references/07-user-guide.md).
// Key = route meta.menu (o espesyal na key). Bawat page:
//   title, intro, steps[], tips[], roles ("admin" | "all"),
//   byType: { BIGASAN: [...tips], SARI_SARI: [...], ... } — multi-business na tips
// ============================================================================

export const GUIDE = {
  dashboard: {
    title: "Dashboard", roles: "all",
    intro: "Buod ng araw: benta, cash sa drawer, utang, at mababang stock.",
    steps: [
      "Admin: tingnan ang Benta ngayon, Gross profit (tantiya), Cash sa mga drawer at Kabuuang utang.",
      "Itapat ang mouse (o i-tap) sa bar ng 'Net sales — huling 7 araw' para makita ang halaga.",
      "Pindutin ang branch button sa kanan-itaas para makita ang Lahat ng branch.",
      "Cashier: makikita ang sariling shift (dapat na cash) at ang benta mo ngayon.",
    ],
    tips: ["Pindutin ang ⟳ para kunin ulit ang pinakabagong numero.", "Ang 'Mababang stock' ay mga produktong umabot na sa reorder point."],
  },
  pos: {
    title: "POS (Pagbenta)", roles: "all",
    intro: "Dito nagbebenta. Kailangang bukas ang shift mo.",
    steps: [
      "Open Shift: ilagay ang barya sa kaha (opening float).",
      "I-scan ang barcode o i-type ang pangalan ng produkto (F2), tapos Enter. O pindutin ang ▼ para pumili sa listahan.",
      "Scan: pindutin para buksan ang camera at i-scan ang barcode o QR code (Android, iPhone o laptop na may camera). Display mode sa itaas: Buttons (default) o Search bar; isang pindot lang para magpalit. Sa Buttons: pumili ng category, tapos pindutin ang produkto. Puwede pa ring mag-scan.",
      "Sa cart, piliin ang Unit, Dami at Disc ₱ kung may discount.",
      "Ibang presyo para sa isang buyer (kung naka-ON sa Settings): i-type ang bagong Presyo sa cart. Para sa bentang iyon lang; pindutin ang ↺ para ibalik ang default.",
      "Optional: pumili ng Customer (kailangan kung Utang).",
      "Bayad (F9): ilagay ang cash na inabot, o GCash/Bank na may reference. Puwedeng pagsabayin.",
      "Tapusin ang benta (Enter), tapos I-print ang resibo o Bagong benta.",
    ],
    tips: [
      "Admin PIN ang kailangan kapag lampas sa max discount o lampas sa credit limit.",
      "Hindi madodoble ang benta kahit mapindot nang dalawang beses o maputol ang internet.",
      "Naka-save ang cart kahit ma-refresh ang page.",
      "Walang internet? Tuloy ang benta (cash o e-wallet). Naka-save sa device at kusang ipapadala pagbalik ng internet. Bawal muna ang utang at ang discount na kailangan ng Admin PIN.",
      "May cash drawer? Pindutin ang 'Buksan ang drawer' (naka-ON sa Settings → Printer). Ang ▾ ay para piliin kung RawBT o USB sa device na ito.",
      "Ang pulang 'Offline' o dilaw na 'naghihintay' sa itaas: pindutin para makita ang mga offline na benta.",
    ],
    byType: {
      BIGASAN: ["Puwede ang 2.5 kg. Ang 'sako' ay kusang kinukuwenta sa kg (hal. 1 sako = 50 kg).", "Ang wholesale na presyo (berde) ay kusang lumalabas kapag naabot ang minimum na kilo."],
      SARI_SARI: ["I-scan ang barcode ng case o tali: kusang case o tali na rin ang unit.", "Para sa tingi, piliin ang unit na piraso o sachet."],
      MINI_GROCERY: ["Mas mabilis ang pag-scan ng barcode. Nakatutok na agad ang search kaya scan lang nang scan."],
      GENERAL_MERCHANDISE: ["Gamitin ang 'Ibang tawag' sa produkto (hal. 'pako 2') para madaling mahanap."],
    },
  },
  sales: {
    title: "Sales Record", roles: "all",
    intro: "Listahan ng benta. Ang cashier ay sariling benta lang ang nakikita.",
    steps: [
      "Salain ayon sa petsa, status o sale no.",
      "I-click ang benta para makita ang detalye at resibo.",
      "Reprint: may tatak na REPRINT at naitatala sa audit log.",
      "Edit (Admin PIN): itama ang maling input (produkto, dami, customer, bayad) habang bukas pa ang shift. Mava-void ang luma at papalitan ng bagong resibo.",
      "Void (Admin PIN): buong benta, habang bukas pa ang shift nito.",
      "Refund (Admin PIN): piliin ang item at dami, kung ibabalik sa stock, at paraan ng pagbalik ng pera.",
    ],
    tips: ["Sarado na ang shift? Hindi na ma-edit o ma-void, kaya Refund ang gamitin."],
  },
  shift: {
    title: "Cash Shift", roles: "all",
    intro: "Ang pera sa kaha mula pagbukas hanggang pagsara.",
    steps: [
      "Tingnan ang Dapat na cash: float + cash na benta + bayad sa utang − refund + cash in − payout − gastos.",
      "Cash in: dagdag na barya o pera. Cash out o Payout: pera na inilabas (Admin, maliban kung pinayagan).",
      "Close shift: bilangin ang pera, ilagay ang Nabilang, at kung may variance, ilagay ang dahilan.",
    ],
    tips: ["Isang bukas na shift lang kada tao.", "Admin: makikita mo ang lahat ng shift ng branch, bukas man o sarado."],
  },
  cashCount: {
    title: "Cash Count", roles: "all",
    intro: "Bilangin ang aktwal na laman ng kaha ng bukas na shift at tingnan kung Tugma, Kulang o Sobra.",
    steps: [
      "Tingnan ang Panimulang pera (opening float ng shift).",
      "Bilangin ang kaha: kada denomination (ilan ang ₱1,000, ₱500…) o kabuuan lang.",
      "Ihambing sa Dapat na laman: panimula + cash na pumasok − cash na lumabas.",
      "May kulang o sobra? Ilagay ang paliwanag, saka I-save ang bilang (bukas pa rin ang shift) o Isara ang shift gamit ang bilang.",
    ],
    tips: ["Puwedeng magbilang kahit kailan habang bukas ang shift, hal. sa palitan ng cashier.", "Pindutin ang I-refresh kung may bagong benta habang nagbibilang.", "Admin: puwedeng piliin ang shift ng ibang cashier sa branch."],
  },
  customers: {
    title: "Customers / Utang", roles: "all",
    intro: "Listahan ng suki at ng kanilang utang.",
    steps: [
      "Bagong Customer: pangalan, phone, address. Ang Admin ang naglalagay ng credit limit (₱0 = bawal umutang).",
      "Sa bawat customer: Profile (tingnan at i-edit ang contact, address, credit limit at remarks), Order history (mga benta niya), Utang history, at Delete.",
      "Utang history: kailan umutang at kailan nagbayad, at kung Bayad na / Kulang pa / Hindi pa bayad ang bawat utang (ang bayad ay napupunta sa pinakalumang utang muna). Dito rin ang Tumanggap ng bayad, Adjustment (Admin), at I-print ang statement.",
    ],
    tips: ["Lumang utang sa kuwaderno? Ilagay sa \"Kasalukuyang utang\" at \"Kailan inutang\" pagkagawa ng customer. Para sa customer na nagawa na: Adjustment → Dagdag, may dahilan.", "Bawal i-delete ang customer na may utang pa. Ang na-delete ay maibabalik sa filter na \"Na-delete\".", "Tumanggap ng bayad: halaga (o 'Buong utang'), paraan, at reference. Papasok ang cash sa drawer ng shift mo. Hindi puwedeng lumampas sa utang."],
    byType: { BIGASAN: ["Karaniwang may utang ang mga carinderia at reseller. Lagyan sila ng credit limit para may hangganan."] },
  },
  products: {
    title: "Products & Pricing", roles: "admin",
    intro: "Ang listahan ng paninda, mga unit at presyo.",
    steps: [
      "Bagong Produkto: nasa itaas ang kailangan: litrato (Kunan, Pumili, o Hanapin online: hanggang 3 mungkahi ayon sa pangalan o barcode), pangalan, category, barcode (i-scan o ✨ para gumawa), presyo, at para sa bago: puhunan at stock ngayon.",
      "Iba pang detalye: SKU, brand, base unit (dito binibilang ang stock), at mas malaking unit.",
      "Units at presyo: magdagdag ng mas malaking unit (sako, case, tali), ang laman nito, presyo at barcode.",
      "Reorder point: kapag umabot dito ang stock, lalabas sa Mababang stock.",
      "Import (Excel o CSV): maraming produkto nang sabay, diretso mula sa Excel file. Tingnan ang gabay na \"Pag-import mula sa Excel\".",
      "I-print ang barcode / QR (kung naka-ON ang Barcode scanning): pindutin ang barcode icon sa tabi ng lapis, ilagay ang Qty, tapos I-print. Marami nang sabay: i-check ang mga produkto (o Piliin lahat) → I-print ang barcode / QR. Natatandaan ang huling settings; pindutin ang Baguhin kung iba ang papel o uri ng code.",
      "Variants (kung naka-ON): pindutin ang icon na diagram sa produkto para gumawa ng size/kulay/flavor. Bawat variant ay may sariling stock, presyo at barcode.",
      "May expiry (kung naka-ON ang Expiry tracking): hihingin ang lot at expiry date sa pag-receive.",
    ],
    tips: ["Bawal ang dobleng barcode.", "Delete (🗑): tuluyang mabubura kung wala pang stock o benta; kung mayroon na, itatago (Archived) para manatili sa stock record at report."],
    byType: {
      BIGASAN: ["Base unit: kg, at i-check ang 'Pwedeng fraction'. Dagdag na unit: sako (laman 50 o 25).", "Ilagay ang Uri ng bigas (Sinandomeng, Dinorado…) para madaling hanapin.", "Wholesale: hal. ₱46/kg kapag 25 kg pataas."],
      SARI_SARI: ["Base unit: piraso, sachet o lata. Dagdag na unit: case, tali o pack, na may sariling presyo at barcode."],
      MINI_GROCERY: ["Ilagay ang barcode ng bawat item at ng case para scan na lang sa POS."],
      GENERAL_MERCHANDISE: ["Base unit: piraso. Dagdag na unit: box o dosena. Gamitin ang SKU at Brand."],
    },
  },
  "import-excel": {
    title: "Pag-import mula sa Excel", roles: "admin",
    intro: "Maglagay ng maraming produkto nang sabay gamit ang Excel (o Google Sheets). Diretso ang Excel file (.xlsx), hindi na kailangang gawing CSV. Hanggang 500 na produkto bawat import.",
    steps: [
      "Sa Products & Pricing → Import, pindutin ang \"I-download ang template (Excel)\". Buksan ito sa Excel. Naka-Text na ang column ng barcode at SKU, kaya hindi masisira ang mahabang barcode o ang 0 sa unahan.",
      "Huwag baguhin ang unang row (mga pangalan ng column). Isang produkto bawat row, simula sa row 2. Ang UNANG sheet lang ang babasahin.",
      "Kailangan lang ang name at price. Puwedeng blangko ang iba (tingnan ang listahan ng column sa ibaba).",
      "I-save gaya ng dati (Ctrl+S) bilang .xlsx. Sa Google Sheets: File → Download → Microsoft Excel (.xlsx). Kung lumang .xls, i-Save As muna bilang \"Excel Workbook (.xlsx)\".",
      "Bumalik sa Import, piliin ang Excel file, at tingnan kung tama ang bilang ng linya. Puwede ring kopyahin ang mga cell sa Excel at i-paste sa kahon.",
      "Pindutin ang I-import. Lalabas kung ilan ang nagawa, at ang dahilan kung may linyang hindi pumasok (hal. dobleng barcode). Ayusin ang mga iyon at i-import ulit ang mga linyang iyon lang.",
    ],
    columns: [
      ["name", "Pangalan ng produkto (kailangan)", "Martilyo"],
      ["sku", "Sariling code mo (optional, bawal ang doble)", "HW-001"],
      ["barcode", "Barcode ng tingi (optional, bawal ang doble)", "4801234567890"],
      ["category", "Category; kusang gagawin kung wala pa", "Hardware"],
      ["baseUnit", "Unit ng tingi: pc, pack, m, kg… (blangko = pc)", "pc"],
      ["price", "Presyo ng isang base unit (kailangan)", "150"],
      ["bigUnit", "Mas malaking unit (optional)", "box"],
      ["bigFactor", "Ilang base unit ang laman ng bigUnit", "12"],
      ["bigPrice", "Presyo ng isang bigUnit", "1700"],
      ["reorderPoint", "Babala kapag ganito na lang ang stock (base unit)", "5"],
    ],
    tips: [
      "Walang ₱ o comma sa presyo: 1500, hindi ₱1,500.",
      "Mag-import muna ng 2–3 produkto para masubukan, bago ang buong listahan.",
      "Ang stock ay hindi kasama sa import. Ilagay ito pagkatapos sa Inventory → Opening.",
      "Hindi nadodoble ang produkto kapag in-import ulit ang may parehong SKU o barcode: lalaktawan ito at sasabihin kung bakit.",
    ],
  },
  inventory: {
    title: "Inventory", roles: "admin",
    intro: "Stock ng aktibong branch, puhunan at halaga.",
    steps: [
      "Mga card sa itaas: Puhunan (dami × puhunan) at Potensyal (dami × retail price) ng lahat ng stock sa branch.",
      "Opening: unang lagay ng stock, kasama ang puhunan kada unit.",
      "Mali ang puhunan? Products & Pricing → I-edit (lapis) → palitan ang Puhunan → I-save. Naka-check ang pagtama rin sa tubo ng mga naibenta na.",
      "Adjust: Dagdag o Bawas, may dahilan (nasira, nawala, nagamit…).",
      "Stock card: lahat ng galaw ng isang produkto (at ang mga batch kung may expiry).",
      "Malapit mag-expire: listahan ng expired at mag-e-expire na batch. I-write off ang expired.",
    ],
    tips: ["Para sa malakihang bilang, gamitin ang Stock Count.", "Hindi puwedeng bawasan nang lampas sa laman.", "Sa paglabas ng stock, inuuna ang walang petsa, tapos ang pinakamalapit mag-expire (FEFO)."],
    byType: { BIGASAN: ["Puwedeng ilagay ang opening sa sako, halimbawa 3 sako. Kusang magiging 150 kg."] },
  },
  transfers: {
    title: "Transfers", roles: "admin",
    intro: "Paglipat ng stock mula sa isang branch papunta sa iba.",
    steps: [
      "Bagong Transfer: mula, papunta, at ang mga produkto at dami.",
      "Ipadala: babawasan ang stock ng pinagmulan (dala ang puhunan at batch).",
      "Tanggapin: ilagay ang talagang dumating. Kapag kulang, kailangan ng paliwanag.",
      "Kanselahin: kung naipadala na, ibabalik ang stock sa pinagmulan.",
    ],
    tips: ["Makikita sa bell ang mga transfer na paparating o hindi pa naipapadala."],
  },
  stockCounts: {
    title: "Stock Count", roles: "admin",
    intro: "Pagbilang ng aktuwal na laman at awtomatikong pag-adjust.",
    steps: ["Bagong Bilang (lahat o isang category).", "Ilagay ang Nabilang. Makikita ang diperensya.", "I-submit, tapos Approve para ma-adjust ang stock."],
    tips: ["Isang bukas na count lang kada branch.", "Buksan ulit kung may itatama bago i-approve."],
  },
  purchases: {
    title: "Purchasing", roles: "admin",
    intro: "Suppliers, Purchase Orders, pagtanggap ng delivery (Goods Receipt) at Supplier Returns.",
    steps: [
      "Suppliers: pangalan, contact, terms.",
      "PO: supplier at mga item, tapos Mark as Ordered.",
      "Goods Receipt: mula sa PO o direkta. Ilagay ang natanggap talaga at ang delivery charge, tapos I-post.",
      "Supplier Return: item na ibabalik, may dahilan, tapos I-post.",
    ],
    tips: ["Bahagya lang dumating? Magiging PARTIAL ang PO. Gumawa ulit ng GR, o Isara (kulang).", "Ang delivery charge ay isinasama sa puhunan (landed cost)."],
  },
  "purchase-doc": {
    title: "Purchase document", roles: "admin",
    intro: "Detalye ng PO, Goods Receipt o Supplier Return.",
    steps: ["I-save ang draft habang inaayos.", "I-post kapag tama na. Hindi na ito mae-edit pagkatapos."],
    tips: ["Cancel lang habang draft pa."],
  },
  expenses: {
    title: "Expenses", roles: "all",
    intro: "Mga gastos ng tindahan (kuryente, upa, sahod…).",
    steps: ["Bagong Gastos: kategorya, halaga, paraan at payee.", "I-check ang 'Kinuha sa cash drawer' kung galing sa kaha.", "I-void kung mali, may dahilan."],
    tips: ["Kusang lumalabas dito ang sahod na binayaran sa Salary Table o payslip. Huwag nang i-type ulit.", "Kasama ang gastos sa Profit estimate.", "Kapag galing sa drawer, kailangang bukas ang shift.", "Cashier: kapag pinayagan ng Admin sa Settings. Cash mula sa sariling shift, ngayong araw, at sariling tala lang ang nakikita."],
  },
  attendance: {
    title: "Attendance", roles: "all",
    intro: "Markahan ang pasok ng mga empleyado kada araw. Dito nanggagaling ang sahod.",
    steps: ["Pindutin ang Present, Late, Half day, OT, Absent o Rest day sa bawat empleyado.", "Late: ilagay muna ang oras ng dating. OT: ilagay muna ang bilang ng oras.", "'Present ang natitira' para sabay-sabay ang hindi pa na-mark."],
    tips: ["May lock kapag kasama na ang araw sa sahod o payslip.", "Cashier: ngayong araw lang, kapag pinayagan ng Admin sa Settings."],
  },
  employees: {
    title: "Employees", roles: "admin",
    intro: "Listahan ng empleyado, rate, at buod ng sahod at bale.",
    steps: ["Bagong Empleyado: pangalan, posisyon at rate.", "Paano binabayaran: Araw-araw (Salary Table) o May payslip (lingguhan, kinsenas, buwanan).", "Pindutin ang pangalan para sa attendance, payslip at bale niya.", "Payslip: piliin ang Mula at Hanggang, Gumawa ng payslip, i-edit ang dagdag at bawas, saka Bayaran."],
    tips: ["Ang bagong rate ay para sa mga susunod na ima-mark na araw.", "Hindi kailangan ng login ang empleyado."],
  },
  salary: {
    title: "Salary Table", roles: "admin",
    intro: "Sahod ng araw ng mga araw-araw ang bayad.",
    steps: ["I-mark muna ang attendance ng araw.", "Bayaran: ilagay ang bonus, allowance, cash advance o bawas kung mayroon.", "Piliin kung sa Cash drawer o sa Owner galing ang pera.", "Bayaran lahat kung pare-pareho ang pinagkunan."],
    tips: ["Kusang naitatala ang sahod sa Expenses, kaya kasama sa Net profit.", "Ang cash advance ay nagiging bale. Hindi ito gastos.", "Ang kinaltas na SSS, PhilHealth at Pag-IBIG ay ilagay sa Expenses kapag inihulog na."],
  },
  loans: {
    title: "Loans & Advances", roles: "admin",
    intro: "Bale at cash advance ng mga empleyado.",
    steps: ["Bagong Bale: empleyado, halaga, at kung sa Cash drawer o Owner galing.", "Bayad: kung cash ang ibinayad ng empleyado.", "Para ikaltas sa sahod, piliin ang bale sa Salary Table o sa Edit ng payslip."],
    tips: ["Pautang ang bale, hindi gastos.", "Kapag may bayad na, i-delete muna ang mga bayad bago ang bale."],
  },
  reports: {
    title: "Reports", roles: "admin",
    intro: "Benta, produkto, stock, shift, purchases, gastos, utang at tubo.",
    steps: ["Pumili ng report sa kaliwa.", "Piliin ang petsa (o Ngayon, 7 araw, Ngayong buwan…).", "CSV para sa Excel. Print / PDF para sa papel."],
    tips: ["Tantiya lang ang Profit estimate (average cost sa oras ng benta).", "I-check ang 'Lahat ng branch' para sa kabuuan.", "Kada uri ng negosyo: hati ng benta at tubo (hal. Bigasan vs Sari-sari). Lagyan ng uri ng negosyo ang produkto o category para walang 'Walang tag'.", "Paghahambing ng branch: lahat ng branch magkakatabi."],
  },
  branches: {
    title: "Branches", roles: "admin",
    intro: "Mga tindahan o puwesto mo, at ang setting ng resibo.",
    steps: ["Bagong Branch: Code (hal. PLK), pangalan, address at contact.", "Resibo: lapad (58mm o 80mm), header at footer."],
    tips: ["Ang aktibong branch (sa sidebar) ang tinitingnan at binebentahan mo.", "Hindi puwedeng i-deactivate ang huling branch.", "May limit ang bilang ng branch. Para magdagdag, humiling sa Settings → Add-ons."],
  },
  users: {
    title: "Manage Users", roles: "admin",
    intro: "Mga account ng staff.",
    steps: ["Bagong User: username, pangalan, password (min. 8), role. Ang Cashier ay kailangang may branch.", "Reset password kapag nakalimot.", "PIN (sa account mo): para sa mga approval sa POS."],
    tips: ["I-deactivate (hindi i-delete) ang staff na umalis."],
  },
  settings: {
    title: "Settings", roles: "admin",
    intro: "Profile ng negosyo, uri ng negosyo, features at mga patakaran sa POS.",
    steps: ["Profile: pangalan, address at contact (lalabas sa resibo).", "Uri ng negosyo: pindutin ang 'Gamitin ang default features'. Para magdagdag ng negosyo o branch, humiling sa Add-ons (may dagdag na bayad, kailangan ng approval).", "POS at payments: paraan ng bayad, max discount, at patakaran sa utang.", "Printer: RawBT para sa Android + Bluetooth thermal printer (sundan ang 3 hakbang). Kung may cash drawer, i-ON ito roon (RawBT o USB) at pindutin ang 'Subukang buksan'."],
    tips: ["Hindi inirerekomenda ang negative stock."],
  },
  audit: { title: "Audit Log", roles: "admin", intro: "Sino, ano, kailan at ano ang binago (luma → bago) para sa mahahalagang aksyon (presyo, stock, edit/void/refund, customer, settings).", steps: ["Salain ayon sa uri (Produkto, Benta, Customer, Settings…).", "Tingnan ang 'Ano ang binago': ang luma ay naka-strike, ang bago ay berde."], tips: ["30 araw lang itinatago ang audit log; kusang nabubura ang mas luma.", "Hindi ito mababago o mabubura ng user."] },
  backup: {
    title: "Data Backup", roles: "admin",
    intro: "Sariling kopya ng data ng tindahan: CSV (Excel), PDF, o Full Backup (JSON).",
    steps: ["Piliin ang petsa: ngayong araw, ngayong buwan, o Mula at Hanggang.", "Piliin ang Records at Reports na isasama (o Piliin lahat).", "Pindutin ang Download CSV o Download PDF.", "Full Backup (JSON): lahat ng data ng negosyo, anumang petsa. Gawin kahit lingguhan."],
    tips: ["May pangalan, contact at utang ng customers ang backup: itago sa ligtas na lugar.", "Hindi kasama sa Full Backup ang password, PIN at mga litrato ng produkto.", "Kopya lang ito: hindi pa ito naibabalik sa app nang kusa."],
  },
  billing: { title: "Billing", roles: "admin", intro: "Status ng subscription at pagbayad.", steps: ["Magbayad sa GCash na nakalagay (Copy).", "Ilagay ang Reference No., halaga at petsa, tapos isumite.", "Hintayin ang verification ng RDT Systems."], tips: [] },
  setup: {
    title: "Setup Wizard", roles: "admin",
    intro: "Gabay sa unang setup ng tindahan. Kusang nache-check ang bawat hakbang kapag may data na.",
    steps: ["Sundan ang mga hakbang mula sa itaas.", "Ang mga optional ay puwedeng Laktawan.", "Tapusin kapag tapos na ang lahat ng kailangan."],
    tips: ["Trial account: kusang bubukas ang wizard kada bukas ng app hanggang pindutin ang Tapusin ang setup.", "Puwedeng itago ang Setup button at ipakita ulit dito sa Gabay."],
  },
};

export const FAQ = [
  { q: "Bakit ako na-logout?", a: "Sa 3:00 AM nagsisimula ang bagong araw, kaya nala-logout ang lahat. Napapa-logout din kapag napalitan ang password o matagal kang walang ginagawa." },
  { q: "Mali ang na-punch na benta?", a: "Kung bukas pa ang shift: Edit (itama at i-save) o Void (Admin PIN). Kung sarado na: Refund." },
  { q: "Kulang ang kaha pagsara?", a: "Ilagay ang totoong nabilang at ang dahilan. Makikita ito ng Admin sa Cashier shifts report." },
  { q: "Paano ilalagay ang lumang utang?", a: "Sa Bagong Customer: ilagay ang 'Kasalukuyang utang' at 'Kailan inutang'. Kung nagawa na ang customer: Adjustment → Dagdag → 'Lumang utang sa kuwaderno'." },
  { q: "Bakit 'tantiya' ang profit?", a: "Average cost sa oras ng benta ang gamit nito. Hindi kasama ang nasirang paninda at mga gastos na hindi naitala." },
];

// Mga hakbang ng Setup Wizard (ang "done" ay galing sa /api/setup)
export const SETUP_STEPS = {
  business: { title: "Uri ng negosyo at features", icon: "bi-grid", desc: "Ang uri ng negosyo mo ang magse-set ng default na features (sako/kg, barcode, utang…).", inline: "business" },
  payments: { title: "Bayad at patakaran sa POS", icon: "bi-credit-card", desc: "Paraan ng bayad, max discount ng cashier nang walang PIN, at patakaran kapag lampas sa credit limit.", inline: "payments" },
  pin: { title: "Admin PIN", icon: "bi-shield-lock", desc: "4–6 na numero na ilalagay mo sa POS para i-approve ang edit ng benta, void, refund, malaking discount at utang na lampas sa limit.", inline: "pin" },
  branch: { title: "Branch at resibo", icon: "bi-receipt", desc: "Address ng tindahan at itsura ng resibo (58mm o 80mm, footer). Magdagdag ng branch sa Branches page kung marami.", inline: "branch" },
  cashier: { title: "Cashier account", icon: "bi-person-badge", desc: "Isang account kada cashier, naka-assign sa branch. Laktawan kung ikaw lang ang magbebenta.", inline: "cashier" },
  products: {
    title: "Mga produkto at stock", icon: "bi-tags", inline: "products", route: "/products", cta: "Buksan ang Products (Import Excel)",
    desc: "Ilagay ang mga paninda sa iisang form: litrato, pangalan, barcode, presyo, puhunan at stock ngayon. Tapos kapag may kahit isang produkto na may stock.",
    byType: {
      BIGASAN: "Bigas: pindutin ang 'Magdagdag ng bigas' para kg ang base (may fraction) at may sako (50 kg).",
      SARI_SARI: "Sari-sari: piraso o sachet ang base; idagdag ang case, tali o pack sa 'Iba pang detalye'.",
      MINI_GROCERY: "Grocery: i-scan ang barcode ng bawat item gamit ang camera o scanner.",
      GENERAL_MERCHANDISE: "General merchandise: piraso, box o dosena; ang SKU ay nasa 'Iba pang detalye'.",
      OTHER_RETAIL: "Piraso ang karaniwang base unit.",
    },
  },
  customers: { title: "Mga suki na may utang", icon: "bi-person-lines-fill", desc: "Ilagay ang mga customer na pinapautang: credit limit (default ₱5,000), at kung mayroon, ang kasalukuyang utang at kailan ito inutang.", route: "/customers", cta: "Buksan ang Customers" },
};
