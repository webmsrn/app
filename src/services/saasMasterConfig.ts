/**
 * SaaS Master Google Sheets Configuration (Superadmin Owner Config)
 * Set your single Master Google Spreadsheet ID and Apps Script Web App Bridge URL here.
 * All madrasas (multi-tenant) automatically sync to this single sheet in your Google Drive.
 * Regular users (Usthads and Parents) will never see Google Sheet configuration screens.
 */

export interface SaasMasterConfig {
  spreadsheetId: string;
  bridgeUrl: string;
}

export const SAAS_MASTER_CONFIG: SaasMasterConfig = {
  // Replace with your Master Google Sheet Spreadsheet ID
  spreadsheetId: "1Ai1g-T2aXWyqFsuT4-VqHMynb-8TE-4AsvSSDYRYLJQ",
  // Replace with your Deployed Google Apps Script Web App Exec URL
  bridgeUrl: "https://script.google.com/macros/s/AKfycbzYz0IpC4oIzenuSLSCXq-tXZS_6BrWyG45v63IHR0ptXCH73FKcW-SbeD3GIw118T5/exec",
};

export function isSaasMasterConfigured(): boolean {
  return (
    Boolean(SAAS_MASTER_CONFIG.spreadsheetId) &&
    SAAS_MASTER_CONFIG.spreadsheetId !== "1Ai1g-T2aXWyqFsuT4-VqHMynb-8TE-4AsvSSDYRYLJQ"
  );
}
