import type { Student, TarbiyahCadenceBucketKey } from "../types";
import {
  ALL_TARBIYAH_CADENCE_BUCKETS,
  getCadenceShortMl,
} from "./tarbiyahCadence";

/** Conservative safe URL length for wa.me/?text= on Android/iOS browsers with UTF-8 Malayalam text. */
export const WHATSAPP_URL_SAFE_LIMIT = 2000;

/**
 * Normalizes a phone string for WhatsApp `wa.me/<number>` links.
 * Handles multi-number values (e.g. "9876543210 / 9876543211"), leading 0 on 11-digit Indian numbers,
 * `00` international prefix, and bare 10-digit Indian mobile numbers.
 */
export function normalizeWhatsAppPhone(raw?: string | null): string {
  const text = String(raw || "").trim();
  if (!text) return "";

  const candidates = text
    .split(/[/,;|&\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const part of candidates) {
    let digits = part.replace(/\D/g, "");
    if (!digits) continue;
    if (digits.startsWith("00") && digits.length > 10) {
      digits = digits.slice(2);
    }
    if (digits.length === 11 && digits.startsWith("0")) {
      digits = digits.slice(1);
    }
    if (digits.length === 10) {
      return `91${digits}`;
    }
    if (digits.length >= 11 && digits.length <= 15) {
      return digits;
    }
  }
  return "";
}

export interface WhatsAppShareUrlResult {
  url: string;
  phone: string;
  urlLength: number;
  isTooLong: boolean;
}

export function buildWhatsAppShareUrl(
  phone: string | undefined | null,
  message: string
): WhatsAppShareUrlResult {
  const normalizedPhone = normalizeWhatsAppPhone(phone);
  const encodedText = encodeURIComponent(message || "");
  const url = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
  return {
    url,
    phone: normalizedPhone,
    urlLength: url.length,
    isTooLong: url.length > WHATSAPP_URL_SAFE_LIMIT,
  };
}

/**
 * Copies text to clipboard and resolves true ONLY when copying actually succeeded.
 * Falls back to execCommand("copy") for iframes / mobile webviews where Clipboard API is restricted.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to textarea fallback.
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "-9999px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return Boolean(ok);
  } catch {
    return false;
  }
}

/**
 * Formats a set/list of cadence buckets in a consistent Malayalam order (daily → weekly → custom → term).
 */
export function formatCadenceBucketsMl(
  buckets: ReadonlyArray<TarbiyahCadenceBucketKey | string>
): string {
  if (!buckets || buckets.length === 0) return "";
  const present = new Set<string>(buckets);
  const ordered: string[] = [];
  ALL_TARBIYAH_CADENCE_BUCKETS.forEach((b) => {
    if (present.has(b)) {
      ordered.push(getCadenceShortMl(b));
      present.delete(b);
    }
  });
  present.forEach((b) => ordered.push(getCadenceShortMl(b)));
  return Array.from(new Set(ordered.filter(Boolean))).join(", ");
}

/**
 * Sorts students by numeric roll number (when present), then alphabetically by name.
 */
export function compareStudentsByRollAndName(a: Student, b: Student): number {
  const rawA = String(a.rollNo ?? a.rollNumber ?? "").trim();
  const rawB = String(b.rollNo ?? b.rollNumber ?? "").trim();
  const numA = rawA ? parseInt(rawA.replace(/\D/g, ""), 10) : NaN;
  const numB = rawB ? parseInt(rawB.replace(/\D/g, ""), 10) : NaN;
  const hasA = Number.isFinite(numA);
  const hasB = Number.isFinite(numB);
  if (hasA && hasB && numA !== numB) return numA - numB;
  if (hasA !== hasB) return hasA ? -1 : 1;
  return String(a.name || "").localeCompare(String(b.name || ""), "ml");
}
