// Shared Date + Time Deadline & Countdown Utilities (Local-Timezone & Backward-Compatible)

export function normalizeDateTimeDeadline(val?: string | null, defaultTime: string = "23:59"): string {
  const s = String(val || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return `${s}T${defaultTime}`;
  }
  return s;
}

export function parseDeadlineTimestampMs(val?: string | null): number | null {
  const s = String(val || "").trim();
  if (!s) return null;

  // Date-only YYYY-MM-DD -> End of that local day (23:59:59.999)
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    return new Date(Number(y), Number(m) - 1, Number(d), 23, 59, 59, 999).getTime();
  }

  // Datetime YYYY-MM-DDTHH:mm(:ss)? — if explicit timezone (Z or +/-HH:MM) is present, honor it; otherwise parse as local wall-clock time
  const dtMatch = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/.exec(s);
  if (dtMatch) {
    const [, y, m, d, hh, mm, ss, tz] = dtMatch;
    if (tz) {
      const tzTs = Date.parse(s);
      if (!Number.isNaN(tzTs)) return tzTs;
    }
    return new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mm),
      ss !== undefined ? Number(ss) : 0,
      0
    ).getTime();
  }

  const parsed = Date.parse(s);
  return Number.isNaN(parsed) ? null : parsed;
}

export function isDeadlineExpired(val?: string | null, nowMs: number = Date.now()): boolean {
  const ts = parseDeadlineTimestampMs(val);
  if (ts === null) return false;
  return nowMs > ts;
}

export function splitDateAndTime(
  val?: string | null,
  defaultTime: string = "23:59"
): { datePart: string; timePart: string } {
  const s = String(val || "").trim();
  if (!s) return { datePart: "", timePart: "" };

  const dateOnly = /^(\d{4}-\d{2}-\d{2})$/.exec(s);
  if (dateOnly) {
    return { datePart: dateOnly[1], timePart: defaultTime };
  }

  const naiveDt = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(s);
  if (naiveDt && !/[Zz]|[+-]\d{2}:?\d{2}$/.test(s)) {
    return { datePart: naiveDt[1], timePart: naiveDt[2] };
  }

  const dt = new Date(s);
  if (Number.isNaN(dt.getTime())) return { datePart: "", timePart: "" };
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  return { datePart: `${y}-${m}-${d}`, timePart: `${hh}:${mm}` };
}

export function joinDateAndTime(
  datePart: string,
  timePart?: string,
  defaultTime: string = "23:59"
): string {
  const d = String(datePart || "").trim();
  if (!d) return "";
  const t = String(timePart || "").trim();
  const safeTime = /^\d{2}:\d{2}$/.test(t) ? t : defaultTime;
  return `${d}T${safeTime}`;
}

export function toLocalDateTimeInputValue(val?: string | null): string {
  if (!val) return "";
  const { datePart, timePart } = splitDateAndTime(val, "23:59");
  if (!datePart) return "";
  return `${datePart}T${timePart || "23:59"}`;
}

export function fromLocalDateTimeInputValue(val?: string | null): string | undefined {
  const s = String(val || "").trim();
  if (!s) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/.exec(s);
  if (match) {
    const [, y, m, d, hh, mm] = match;
    return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0, 0).toISOString();
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? undefined : dt.toISOString();
}

export function formatDeadlineDisplayMl(val?: string | null): string {
  const s = String(val || "").trim();
  if (!s) return "";
  const { datePart, timePart } = splitDateAndTime(s, "23:59");
  if (!datePart) return s;
  const [y, m, d] = datePart.split("-");
  const [hhStr, mmStr] = (timePart || "23:59").split(":");
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  const suffix = hh >= 12 ? "PM" : "AM";
  const hr12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${d}/${m}/${y} · ${String(hr12).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${suffix}`;
}

export interface CountdownParts {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

export function getRemainingCountdownParts(
  targetVal?: string | null,
  nowMs: number = Date.now()
): CountdownParts | null {
  const ts = parseDeadlineTimestampMs(targetVal);
  if (ts === null) return null;
  const diff = ts - nowMs;
  if (diff <= 0) {
    return { totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { totalMs: diff, days, hours, minutes, seconds, expired: false };
}
