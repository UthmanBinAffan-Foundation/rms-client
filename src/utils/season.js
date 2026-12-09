// Christmas edition: Dec 1 – Jan 15, ayon sa oras sa Pilipinas (Asia/Manila)
export function isChristmasSeason(date = new Date()) {
  const [m, d] = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "numeric", day: "numeric" })
    .format(date).split("/").map(Number);
  return m === 12 || (m === 1 && d <= 15);
}
