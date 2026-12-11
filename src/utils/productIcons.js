// ============================================================================
// Built-in na icon ng produkto (emoji). Walang file na dina-download at walang
// naiimbak sa database maliban sa mismong emoji (ilang byte) kapag pinili ng user.
// Kapag walang napili (icon = ""), hinuhulaan ayon sa pangalan, tapos sa category.
// Ang pinakamahabang tumugmang salita ang panalo (hal. "motor oil" bago "oil", "ice cream" bago "ice").
// ============================================================================
export const ICON_GROUPS = [
  { group: "Inumin", items: [
    { e: "☕", label: "Kape", keys: ["kape", "coffee", "3in1", "nescafe", "kopiko", "great taste", "cappuccino"] },
    { e: "🍵", label: "Tsaa / Milo", keys: ["tsaa", "tea", "milo", "ovaltine", "choco drink"] },
    { e: "🥛", label: "Gatas", keys: ["gatas", "milk", "bear brand", "alaska", "birch tree", "evap", "condensada", "condensed"] },
    { e: "🧃", label: "Juice", keys: ["juice", "zesto", "tang", "nestea", "c2", "minute maid", "del monte juice"] },
    { e: "🥤", label: "Softdrinks", keys: ["softdrink", "soft drink", "coke", "coca", "pepsi", "sprite", "royal", "rc cola", "mountain dew", "7up", "mismo", "sarsi"] },
    { e: "⚡", label: "Energy drink", keys: ["energy", "cobra", "sting", "red bull", "extra joss", "gatorade", "pocari"] },
    { e: "💧", label: "Tubig", keys: ["tubig", "water", "mineral", "purified", "distilled", "nature spring", "wilkins", "absolute"] },
    { e: "🍺", label: "Beer", keys: ["beer", "serbesa", "red horse", "san miguel", "pale pilsen", "tanduay ice"] },
    { e: "🥃", label: "Alak", keys: ["alak", "gin", "ginebra", "emperador", "tanduay", "rum", "brandy", "lambanog", "wine"] },
    { e: "🧊", label: "Yelo", keys: ["yelo", "ice tube", "ice cube", "ice"] },
  ] },
  { group: "Pagkain", items: [
    { e: "🍜", label: "Noodles", keys: ["noodle", "pancit", "canton", "lucky me", "payless", "nissin", "mami", "sotanghon", "bihon", "ramen", "cup noodle"] },
    { e: "🥫", label: "De lata", keys: ["delata", "de lata", "sardinas", "sardines", "corned", "meat loaf", "luncheon", "tuna", "ligo", "555", "argentina", "spam", "vienna", "beef loaf", "mackerel"] },
    { e: "🍞", label: "Tinapay", keys: ["tinapay", "bread", "pandesal", "loaf", "gardenia", "monay", "ensaymada", "hopia"] },
    { e: "🍪", label: "Biskwit", keys: ["biscuit", "biskwit", "cracker", "skyflakes", "fita", "rebisco", "cream-o", "oreo", "cookies", "magic flakes", "hansel"] },
    { e: "🍟", label: "Chichirya", keys: ["chichirya", "chips", "chippy", "piattos", "nova", "clover", "oishi", "boy bawang", "cornick", "snack", "potato"] },
    { e: "🍬", label: "Candy", keys: ["candy", "kendi", "mentos", "halls", "white rabbit", "max", "lollipop", "chewing gum", "bubble gum", "chocolate", "tsokolate"] },
    { e: "🍦", label: "Ice cream", keys: ["ice cream", "sorbetes", "popsicle", "ice candy"] },
    { e: "🥚", label: "Itlog", keys: ["itlog", "egg", "balut", "pugo"] },
    { e: "🍗", label: "Manok", keys: ["manok", "chicken", "hotdog", "longganisa", "tocino", "chorizo", "nuggets"] },
    { e: "🥩", label: "Karne", keys: ["karne", "baboy", "pork", "beef", "baka", "liempo", "giniling", "meat"] },
    { e: "🐟", label: "Isda", keys: ["isda", "fish", "tilapia", "bangus", "galunggong", "tuyo", "daing", "dilis", "pusit", "hipon"] },
    { e: "🥬", label: "Gulay", keys: ["gulay", "vegetable", "repolyo", "pechay", "kangkong", "sitaw", "talong", "ampalaya", "carrot", "kamatis", "sibuyas", "bawang", "luya", "patatas"] },
    { e: "🍌", label: "Prutas", keys: ["prutas", "fruit", "saging", "banana", "mansanas", "apple", "orange", "mangga", "pakwan"] },
  ] },
  { group: "Bigas at butil", items: [
    { e: "🍚", label: "Bigas", keys: ["bigas", "rice", "dinorado", "sinandomeng", "jasmine", "milagrosa", "angelica", "well milled", "nfa", "malagkit", "glutinous", "brown rice", "red rice"] },
    { e: "🌽", label: "Mais", keys: ["mais", "corn", "grits"] },
    { e: "🥜", label: "Munggo / butil", keys: ["munggo", "monggo", "mung", "beans", "butil", "sitsaro", "mani", "peanut", "oats"] },
    { e: "🌾", label: "Harina / Feeds", keys: ["harina", "flour", "feeds", "darak", "pakain", "palay"] },
  ] },
  { group: "Pampalasa", items: [
    { e: "🧂", label: "Asin / asukal", keys: ["asin", "salt", "asukal", "sugar", "vetsin", "msg", "paminta", "pepper", "magic sarap", "seasoning", "knorr", "cube", "pampalasa"] },
    { e: "🍶", label: "Toyo / suka", keys: ["toyo", "soy sauce", "suka", "vinegar", "patis", "fish sauce", "datu puti", "silver swan", "oyster sauce", "bagoong"] },
    { e: "🍅", label: "Ketchup / sarsa", keys: ["ketchup", "catsup", "banana ketchup", "sarsa", "sauce", "tomato sauce", "spaghetti sauce", "mayonnaise", "mayo", "dressing"] },
    { e: "🍳", label: "Mantika", keys: ["mantika", "cooking oil", "oil", "baguio oil", "minola", "palm oil", "margarine", "butter", "palaman", "peanut butter", "jam"] },
    { e: "🌶️", label: "Sili", keys: ["sili", "chili", "hot sauce"] },
  ] },
  { group: "Bahay at panlinis", items: [
    { e: "🧼", label: "Sabon", keys: ["sabon", "soap", "safeguard", "palmolive", "dove", "bar soap", "panlaba", "detergent", "tide", "ariel", "surf", "champion", "pride", "breeze", "downy", "fabcon"] },
    { e: "🧴", label: "Shampoo / lotion", keys: ["shampoo", "conditioner", "creamsilk", "sunsilk", "head & shoulders", "lotion", "cologne", "deodorant", "alcohol", "baby oil", "pomade", "gel"] },
    { e: "🦷", label: "Toothpaste", keys: ["toothpaste", "toothbrush", "colgate", "close up", "hapee", "sipilyo", "mouthwash"] },
    { e: "🧻", label: "Tissue", keys: ["tissue", "toilet paper", "napkin", "sanitary", "whisper", "modess", "diaper", "lampin", "pampers", "wipes"] },
    { e: "🧽", label: "Panghugas", keys: ["dishwashing", "joy", "panghugas", "sponge", "scrub", "steel wool", "zonrox", "bleach", "lysol", "domex", "muriatic", "pinesol", "panlinis"] },
    { e: "🦟", label: "Insecticide", keys: ["baygon", "katol", "insect", "mosquito", "lamok", "rat", "daga"] },
    { e: "🕯️", label: "Kandila / posporo", keys: ["kandila", "candle", "posporo", "match", "lighter"] },
    { e: "🔋", label: "Battery / ilaw", keys: ["battery", "baterya", "bulb", "bombilya", "flashlight", "led", "extension"] },
    { e: "🛍️", label: "Plastik / supot", keys: ["plastic", "plastik", "supot", "cellophane", "bag", "styro", "cup", "baso", "straw"] },
  ] },
  { group: "Iba pa", items: [
    { e: "🔥", label: "LPG / uling", keys: ["lpg", "gasul", "petron gasul", "solane", "regasco", "tangke", "uling", "charcoal"] },
    { e: "🚬", label: "Sigarilyo", keys: ["sigarilyo", "cigarette", "marlboro", "fortune", "hope", "mighty", "winston", "philip", "jackpot", "vape"] },
    { e: "💊", label: "Gamot", keys: ["gamot", "medicine", "biogesic", "neozep", "bioflu", "paracetamol", "decolgen", "alaxan", "tablet", "capsule", "vitamins", "bandage", "band-aid"] },
    { e: "📱", label: "Load / e-pins", keys: ["load", "eload", "e-load", "prepaid", "globe", "smart", "tnt", "tm", "dito", "gcash", "sim"] },
    { e: "📒", label: "School supplies", keys: ["notebook", "kuwaderno", "papel", "paper", "ballpen", "pen", "lapis", "pencil", "eraser", "crayon", "folder", "envelope", "bond paper"] },
    { e: "🍼", label: "Pambata", keys: ["baby", "bote ng bata", "feeding", "formula", "cerelac", "nido", "lactum", "bonna", "s-26"] },
    { e: "🐶", label: "Pet food", keys: ["dog food", "cat food", "pedigree", "whiskas", "pet"] },
    { e: "🛢️", label: "Langis / gasolina", keys: ["gasolina", "gasoline", "diesel", "kerosene", "gaas", "motor oil", "2t"] },
    { e: "📦", label: "Iba pa", keys: [] },
  ] },
];

export const ALL_ICONS = ICON_GROUPS.flatMap((g) => g.items);
// Naka-save sa product.icon kapag sinadyang walang icon (iba sa "" = auto)
export const NO_ICON = "-";
const KEYS = ALL_ICONS.flatMap((it) => it.keys.map((k) => [k, it.e])).sort((a, b) => b[0].length - a[0].length);

const norm = (s) => ` ${String(s || "").toLowerCase().replace(/[^a-z0-9&+-]+/g, " ").trim()} `;
// Tumutugma ang salita kapag simula ito ng isang salita sa pangalan (hal. "kape" sa "Kape 3in1",
// "sardinas" sa "Sardinas 155g"); "ice" ay hindi tutugma sa "rice".
const hits = (text, key) => text.includes(` ${key}`);

// Hulaan ang icon mula sa teksto (pangalan o category). "" kung walang tugma.
export function guessIcon(text) {
  const t = norm(text);
  if (t.trim() === "") return "";
  for (const [k, e] of KEYS) if (hits(t, k)) return e;
  return "";
}

// Icon na ipapakita: pinili ng user → hula sa pangalan → hula sa category → "".
// Naka-cache ang hula (pangalan + brand + category) para isang beses lang kinukuwenta
// bawat produkto, kahit ilang beses mag-render ang POS.
const cache = new Map();
export function iconFor(p, categoryName = "") {
  if (p?.icon === NO_ICON) return "";
  if (p?.icon) return p.icon;
  const key = `${p?.name || ""}\u0001${p?.brand || ""}\u0001${categoryName}`;
  let e = cache.get(key);
  if (e === undefined) {
    e = guessIcon(`${p?.name || ""} ${p?.brand || ""}`) || guessIcon(categoryName);
    if (cache.size > 5000) cache.clear();
    cache.set(key, e);
  }
  return e;
}
