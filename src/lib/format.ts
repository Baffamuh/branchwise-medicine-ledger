export const COMPANY_NAME = "U.A.S RAHAMAH PHARMACEUTICALS";
export const COMPANY_LEGAL_NAME = "U.A.S Rahamah Pharmaceuticals Nig. Ltd.";
const TIME_ZONE = "Africa/Lagos";

const nairaFormat = new Intl.NumberFormat("en-NG", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatAmount(value: number): string {
  return nairaFormat.format(value);
}

export function formatNaira(value: number): string {
  return `₦${nairaFormat.format(value)}`;
}

/** A calendar date such as an expiry date, stored as YYYY-MM-DD. */
export function formatDay(value: string | null | undefined): string {
  if (!value) return "—";
  const [y, m, d] = value.slice(0, 10).split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[Number(m) - 1];
  if (!y || !month || !d) return value;
  return `${Number(d)} ${month} ${y}`;
}

const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

export function formatDateTime(value: string): string {
  return dateTimeFormat.format(new Date(value));
}

/** Today's date in Nigeria as YYYY-MM-DD. */
export function todayInLagos(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);
}

/** Nigeria is UTC+1 all year, so a local day starts at 00:00+01:00. */
export function lagosDayStart(day: string): string {
  return new Date(`${day}T00:00:00+01:00`).toISOString();
}

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
