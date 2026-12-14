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
  spreadsheetId: "YOUR_MASTER_SPREADSHEET_ID_HERE",
  // Replace with your Deployed Google Apps Script Web App Exec URL
  bridgeUrl: "YOUR_APPS_SCRIPT_WEB_APP_URL_HERE",
};

export function isSaasMasterConfigured(): boolean {
  return (
    Boolean(SAAS_MASTER_CONFIG.spreadsheetId) &&
    SAAS_MASTER_CONFIG.spreadsheetId !== "YOUR_MASTER_SPREADSHEET_ID_HERE"
  );
}
