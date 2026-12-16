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
      "Kung naka-button ang POS (walang search box): pumili ng category sa itaas, tapos pindutin ang produkto. Puwede pa ring mag-scan.",
      "Sa cart, piliin ang Unit, Dami at Disc ₱ kung may discount.",
      "Optional: pumili ng Customer (kailangan kung Utang).",
      "Bayad (F9): ilagay ang cash na inabot, o GCash/Bank na may reference. Puwedeng pagsabayin.",
      "Tapusin ang benta (Enter), tapos I-print ang resibo o Bagong benta.",
    ],
    tips: [
      "Admin PIN ang kailangan kapag lampas sa max discount o lampas sa credit limit.",
      "Hindi madodoble ang benta kahit mapindot nang dalawang beses o maputol ang internet.",
      "Naka-save ang cart kahit ma-refresh ang page.",
      "Walang internet? Tuloy ang benta (cash o e-wallet). Naka-save sa device at kusang ipapadala pagbalik ng internet. Bawal muna ang utang at ang discount na kailangan ng Admin PIN.",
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
      "Void (Admin PIN): buong benta, habang bukas pa ang shift nito.",
      "Refund (Admin PIN): piliin ang item at dami, kung ibabalik sa stock, at paraan ng pagbalik ng pera.",
    ],
    tips: ["Sarado na ang shift? Hindi na ma-void, kaya Refund ang gamitin."],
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
  customers: {
    title: "Customers / Utang", roles: "all",
    intro: "Listahan ng suki at ng kanilang utang.",
    steps: [
      "Bagong Customer: pangalan, phone, address. Ang Admin ang naglalagay ng credit limit (₱0 = bawal umutang).",
      "Tab na Aging ng utang: gaano na katagal ang utang (0–30, 31–60, 61–90, 90+ na araw).",
      "I-click ang customer: Tumanggap ng bayad, Adjustment, Statement.",
    ],
    tips: ["Lumang utang sa kuwaderno? Adjustment → Dagdag, may dahilan.", "Bawal i-archive ang customer na may utang pa."],
    byType: { BIGASAN: ["Karaniwang may utang ang mga carinderia at reseller. Lagyan sila ng credit limit para may hangganan."] },
  },
  customer: {
    title: "Detalye ng Customer", roles: "all",
    intro: "Utang, edad ng utang, mga bayad, at statement.",
    steps: [
      "Tumanggap ng bayad: halaga (o 'Buong utang'), paraan, at reference. Papasok ang cash sa drawer ng shift mo.",
      "Adjustment (Admin): Dagdag o Bawas, may dahilan.",
      "Statement: piliin ang petsa, Ipakita, tapos I-print.",
    ],
    tips: ["Hindi puwedeng lumampas ang bayad sa utang."],
  },
  products: {
    title: "Products & Pricing", roles: "admin",
    intro: "Ang listahan ng paninda, mga unit at presyo.",
    steps: [
      "Bagong Produkto: nasa itaas ang kailangan: litrato (Kunan o Pumili), pangalan, category, barcode (i-scan o ✨ para gumawa), presyo, at para sa bago: puhunan at stock ngayon.",
      "Iba pang detalye: SKU, brand, base unit (dito binibilang ang stock), at mas malaking unit.",
      "Units at presyo: magdagdag ng mas malaking unit (sako, case, tali), ang laman nito, presyo at barcode.",
      "Reorder point: kapag umabot dito ang stock, lalabas sa Mababang stock.",
      "Import CSV: maraming produkto nang sabay, galing sa Excel. Tingnan ang gabay na \"Pag-import mula sa Excel\".",
      "Variants (kung naka-ON): pindutin ang icon na diagram sa produkto para gumawa ng size/kulay/flavor. Bawat variant ay may sariling stock, presyo at barcode.",
      "May expiry (kung naka-ON ang Expiry tracking): hihingin ang lot at expiry date sa pag-receive.",
    ],
    tips: ["Bawal ang dobleng barcode.", "Archive (hindi delete) para manatili sa lumang benta at report."],
    byType: {
      BIGASAN: ["Base unit: kg, at i-check ang 'Pwedeng fraction'. Dagdag na unit: sako (laman 50 o 25).", "Ilagay ang Uri ng bigas (Sinandomeng, Dinorado…) para madaling hanapin.", "Wholesale: hal. ₱46/kg kapag 25 kg pataas."],
      SARI_SARI: ["Base unit: piraso, sachet o lata. Dagdag na unit: case, tali o pack, na may sariling presyo at barcode."],
      MINI_GROCERY: ["Ilagay ang barcode ng bawat item at ng case para scan na lang sa POS."],
      GENERAL_MERCHANDISE: ["Base unit: piraso. Dagdag na unit: box o dosena. Gamitin ang SKU at Brand."],
    },
  },
  "import-excel": {
    title: "Pag-import mula sa Excel", roles: "admin",
    intro: "Maglagay ng maraming produkto nang sabay gamit ang Excel (o Google Sheets). Hanggang 500 na produkto bawat import.",
    steps: [
      "Sa Products & Pricing → Import CSV, pindutin ang \"I-download ang template\". Buksan ito sa Excel.",
      "Bago mag-type, i-highlight ang buong column ng barcode → right-click → Format Cells → Text. Kung hindi, gagawin ng Excel na 4.80123E+12 ang barcode at masisira ito.",
      "Huwag baguhin ang unang row (mga pangalan ng column). Isang produkto bawat row, simula sa row 2.",
      "Kailangan lang ang name at price. Puwedeng blangko ang iba (tingnan ang listahan ng column sa ibaba).",
      "I-save: File → Save As → CSV UTF-8 (Comma delimited) (*.csv). Kung wala ito sa Excel mo, CSV (Comma delimited) ang piliin. Sa Google Sheets: File → Download → CSV.",
      "Bumalik sa Import CSV, piliin ang file, at tingnan kung tama ang bilang ng linya.",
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
      "Opening: unang lagay ng stock, kasama ang puhunan kada unit.",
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
    title: "Expenses", roles: "admin",
    intro: "Mga gastos ng tindahan (kuryente, upa, sahod…).",
    steps: ["Bagong Gastos: kategorya, halaga, paraan at payee.", "I-check ang 'Kinuha sa cash drawer' kung galing sa kaha.", "I-void kung mali, may dahilan."],
    tips: ["Kasama ang gastos sa Profit estimate.", "Kapag galing sa drawer, kailangang bukas ang shift."],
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
    steps: ["Profile: pangalan, address at contact (lalabas sa resibo).", "Uri ng negosyo: pindutin ang 'Gamitin ang default features'. Para magdagdag ng negosyo o branch, humiling sa Add-ons (may dagdag na bayad, kailangan ng approval).", "POS at payments: paraan ng bayad, max discount, at patakaran sa utang.", "Printer: RawBT para sa Android + Bluetooth thermal printer (sundan ang 4 na hakbang), at cash drawer na bubukas sa benta na may cash."],
    tips: ["Hindi inirerekomenda ang negative stock."],
  },
  audit: { title: "Audit Log", roles: "admin", intro: "Sino, ano at kailan para sa mahahalagang aksyon (presyo, stock, void, refund, approval).", steps: ["Salain ayon sa aksyon o petsa."], tips: ["Hindi nabubura ang audit log."] },
  billing: { title: "Billing", roles: "admin", intro: "Status ng subscription at pagbayad.", steps: ["Magbayad sa GCash na nakalagay (Copy).", "Ilagay ang Reference No., halaga at petsa, tapos isumite.", "Hintayin ang verification ng RDT Systems."], tips: [] },
  setup: {
    title: "Setup Wizard", roles: "admin",
    intro: "Gabay sa unang setup ng tindahan. Kusang nache-check ang bawat hakbang kapag may data na.",
    steps: ["Sundan ang mga hakbang mula sa itaas.", "Ang mga optional ay puwedeng Laktawan.", "Tapusin kapag tapos na ang lahat ng kailangan."],
    tips: ["Puwedeng itago muna at buksan ulit dito sa Gabay."],
  },
};

export const FAQ = [
  { q: "Bakit ako na-logout?", a: "Sa 3:00 AM nagsisimula ang bagong araw, kaya nala-logout ang lahat. Napapa-logout din kapag napalitan ang password o matagal kang walang ginagawa." },
  { q: "Mali ang na-punch na benta?", a: "Kung bukas pa ang shift: Void (Admin PIN). Kung sarado na: Refund." },
  { q: "Kulang ang kaha pagsara?", a: "Ilagay ang totoong nabilang at ang dahilan. Makikita ito ng Admin sa Cashier shifts report." },
  { q: "Paano ilalagay ang lumang utang?", a: "Gumawa ng customer → Adjustment → Dagdag → 'Lumang utang sa kuwaderno'." },
  { q: "Bakit 'tantiya' ang profit?", a: "Average cost sa oras ng benta ang gamit nito. Hindi kasama ang nasirang paninda at mga gastos na hindi naitala." },
];

// Mga hakbang ng Setup Wizard (ang "done" ay galing sa /api/setup)
export const SETUP_STEPS = {
  profile: { title: "Profile ng negosyo", icon: "bi-shop", desc: "Pangalan, may-ari, address at contact. Lalabas ito sa resibo.", inline: "profile" },
  business: { title: "Uri ng negosyo at features", icon: "bi-grid", desc: "Ang uri ng negosyo mo ang magse-set ng default na features (sako/kg, barcode, utang…).", inline: "business" },
  payments: { title: "Bayad at patakaran sa POS", icon: "bi-credit-card", desc: "Paraan ng bayad, max discount ng cashier nang walang PIN, at patakaran kapag lampas sa credit limit.", inline: "payments" },
  pin: { title: "Admin PIN", icon: "bi-shield-lock", desc: "4–6 na numero na ilalagay mo sa POS para i-approve ang void, refund, malaking discount at utang na lampas sa limit.", inline: "pin" },
  branch: { title: "Branch at resibo", icon: "bi-receipt", desc: "Address ng tindahan at itsura ng resibo (58mm o 80mm, footer). Magdagdag ng branch sa Branches page kung marami.", inline: "branch" },
  cashier: { title: "Cashier account", icon: "bi-person-badge", desc: "Isang account kada cashier, naka-assign sa branch. Laktawan kung ikaw lang ang magbebenta.", inline: "cashier" },
  products: {
    title: "Mga produkto at presyo", icon: "bi-tags", desc: "Ilagay ang mga paninda. Puwedeng isa-isa dito, o maramihan sa Import CSV.", inline: "product", route: "/products", cta: "Buksan ang Products",
    byType: {
      BIGASAN: "Bigas: kg ang base unit, may 'sako' (50 o 25 kg).",
      SARI_SARI: "Sari-sari: piraso o sachet ang base, may case, tali o pack.",
      MINI_GROCERY: "Grocery: piraso ang base, may barcode ang bawat item.",
      GENERAL_MERCHANDISE: "General merchandise: piraso, box o dosena, na may SKU.",
      OTHER_RETAIL: "Piraso ang karaniwang base unit.",
    },
  },
  rice: { title: "Bigas: kilo at sako", icon: "bi-basket", desc: "Kahit isang bigas na kg ang base (may fraction) at may unit na sako. Dito nanggagaling ang sako ↔ kg sa POS at stock.", inline: "product", preset: "BIGASAN", route: "/products", cta: "Buksan ang Products" },
  barcodes: { title: "Barcodes", icon: "bi-upc-scan", desc: "Ilagay ang barcode sa mga produkto (at sa case) para scan na lang sa POS.", route: "/products", cta: "Buksan ang Products" },
  stock: { title: "Opening stock", icon: "bi-box-seam", desc: "Ang laman ng tindahan ngayon at ang puhunan kada unit. Ito ang simula ng bilang at ng tubo.", inline: "stock", route: "/inventory", cta: "Buksan ang Inventory" },
  suppliers: { title: "Suppliers", icon: "bi-truck", desc: "Mga pinagbibilhan mo, para sa Purchasing at pagtanggap ng delivery.", route: "/purchasing", cta: "Buksan ang Purchasing" },
  customers: { title: "Mga suki na may utang", icon: "bi-person-lines-fill", desc: "Ilagay ang mga customer na pinapautang at ang kanilang credit limit. Ang lumang utang ay sa Adjustment → Dagdag.", route: "/customers", cta: "Buksan ang Customers" },
  firstSale: { title: "Unang benta", icon: "bi-cart-check", desc: "Buksan ang shift sa POS, magbenta, at isara ang shift sa dulo ng araw.", route: "/pos", cta: "Buksan ang POS" },
};

// Preset ng mabilis na produkto ayon sa uri ng negosyo
export const PRODUCT_PRESETS = {
  BIGASAN: { label: "Bigas", base: { code: "kg", label: "Kilo" }, allowFraction: true, big: { code: "sako", label: "Sako (50 kg)", factor: 50 }, category: "Bigas", rice: true },
  SARI_SARI: { label: "Sari-sari item", base: { code: "pc", label: "Piraso" }, big: { code: "case", label: "Case", factor: 24 }, category: "Snacks" },
  MINI_GROCERY: { label: "Grocery item", base: { code: "pc", label: "Piraso" }, big: { code: "case", label: "Case", factor: 24 }, category: "Delata" },
  GENERAL_MERCHANDISE: { label: "Merchandise", base: { code: "pc", label: "Piraso" }, big: { code: "box", label: "Box", factor: 12 }, category: "Gamit sa Bahay" },
  OTHER_RETAIL: { label: "Produkto", base: { code: "pc", label: "Piraso" }, big: null, category: "Pangkalahatan" },
};
