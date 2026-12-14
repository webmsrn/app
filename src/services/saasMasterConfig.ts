/**
 * SaaS Master Google Sheets Configuration (Superadmin Owner Config)
 * All madrasas (multi-tenant) automatically sync to this single Master Sheet
 * in the SaaS Owner's Google Drive via the deployed Google Apps Script Bridge.
 * Regular users (Sadar, Class Usthads, Parents) never see Google Sheet settings.
 */

export interface SaasMasterConfig {
  spreadsheetId: string;
  bridgeUrl: string;
}

export const SAAS_MASTER_CONFIG: SaasMasterConfig = {
  spreadsheetId: "1Ai1g-T2aXWyqFsuT4-VqHMynb-8TE-4AsvSSDYRYLJQ",
  bridgeUrl:
    "https://script.google.com/macros/s/AKfycbzYz0IpC4oIzenuSLSCXq-tXZS_6BrWyG45v63IHR0ptXCH73FKcW-SbeD3GIw118T5/exec",
};

export function isSaasMasterConfigured(): boolean {
  const sid = String(SAAS_MASTER_CONFIG.spreadsheetId || "").trim();
  const burl = String(SAAS_MASTER_CONFIG.bridgeUrl || "").trim();
  return (
    Boolean(sid) &&
    Boolean(burl) &&
    !sid.includes("YOUR_MASTER") &&
    !burl.includes("YOUR_APPS_SCRIPT")
  );
}

export interface SaasSadarSession {
  madrasaId: string;
  madrasaName: string;
  username: string;
  regNo?: string;
  place?: string;
  whatsapp?: string;
  academicYear?: string;
  loggedInAt: string;
}

export const SADAR_SESSION_STORAGE_KEY = "seamanager_sadar_session_v1";

export function loadSadarSession(): SaasSadarSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SADAR_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.madrasaId || !parsed?.username) return null;
    return parsed as SaasSadarSession;
  } catch {
    return null;
  }
}

export function saveSadarSession(session: SaasSadarSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!session) {
      localStorage.removeItem(SADAR_SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(SADAR_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {}
}

export function clearSadarSession(): void {
  saveSadarSession(null);
}
