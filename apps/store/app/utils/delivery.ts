/** Delivery takes 3 to 5 working days; Saturday and Sunday don't count. */
const FASTEST = 3;
const SLOWEST = 5;
const TIME_ZONE = "Asia/Karachi";

/** Today's calendar date in Pakistan, as a UTC-midnight Date for plain day arithmetic. */
function todayInPakistan(now: Date): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now); // "2026-12-15"
  return new Date(`${parts}T00:00:00Z`);
}

function addWorkingDays(from: Date, days: number): Date {
  const date = new Date(from);
  let added = 0;
  while (added < days) {
    date.setUTCDate(date.getUTCDate() + 1);
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) added++;
  }
  return date;
}

const day = (date: Date) => date.getUTCDate();
const month = (date: Date) => date.toLocaleString("en-GB", { month: "long", timeZone: "UTC" });

/**
 * When an order placed at `now` should arrive, e.g. "18 – 22 December" or
 * "31 December – 4 January". Public holidays aren't accounted for.
 */
export function expectedDelivery(now: Date): string {
  const today = todayInPakistan(now);
  const from = addWorkingDays(today, FASTEST);
  const to = addWorkingDays(today, SLOWEST);
  return month(from) === month(to)
    ? `${day(from)} – ${day(to)} ${month(to)}`
    : `${day(from)} ${month(from)} – ${day(to)} ${month(to)}`;
}
