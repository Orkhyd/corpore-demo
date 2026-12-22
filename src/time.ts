import type { IsoDate } from "../shared/state";

export const DEFAULT_TZ = "Europe/Paris";
export const NIGHT_HOURS = 4;

export function localDay(timeZone: string, now: Date): IsoDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(now.getTime() - NIGHT_HOURS * 3_600_000));
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}
