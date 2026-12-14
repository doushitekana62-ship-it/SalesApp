/**
 * SWIF ASIA MFI Leads API
 * Read-only bridge for the "Leads" tab.
 * Configure Script Properties:
 *   SPREADSHEET_ID = 128eJ7rW2yMkGdeE-W3nIZLcE_kyjSFbMjaRkJmr68-U
 *   MFI_API_SECRET = same high-entropy secret configured in Supabase Edge Function
 */
function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const configuredSecret = PropertiesService.getScriptProperties().getProperty("MFI_API_SECRET");
    if (!configuredSecret || body.secret !== configuredSecret) {
      return json_({ success: false, message: "Unauthorized" });
    }
    if (body.action !== "list") {
      return json_({ success: false, message: "Unsupported action" });
    }

    const spreadsheetId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
    if (!spreadsheetId) throw new Error("Missing SPREADSHEET_ID Script Property");

    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetByName("Leads");
    if (!sheet) throw new Error('Sheet "Leads" was not found');

    const values = sheet.getDataRange().getDisplayValues();
    if (!values.length) return json_({ success: true, total: 0, data: [] });

    const headers = values[0].map(function (v) { return String(v || "").trim(); });
    const required = ["Visitor Company", "Visitor Name"];
    // Lead Reference ID is optional: the Leads tab is the source of truth for all visible columns.
    const missing = required.filter(function (name) { return headers.indexOf(name) < 0; });
    if (missing.length) throw new Error("Missing required columns: " + missing.join(", "));

    const data = values.slice(1).filter(function (row) {
      return row.some(function (cell) { return String(cell || "").trim() !== ""; });
    }).map(function (row) {
      const item = {};
      headers.forEach(function (header, index) {
        if (header) item[header] = row[index] || "";
      });
      return item;
    });

    return json_({ success: true, sheet: "Leads", total: data.length, data: data });
  } catch (error) {
    return json_({ success: false, message: error.message || String(error) });
  }
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Run manually in Apps Script to verify the configured spreadsheet and Leads tab. Read-only. */
function testLeadsSheet() {
  const id = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!id) throw new Error("Missing SPREADSHEET_ID Script Property");
  const ss = SpreadsheetApp.openById(id);
  const sheet = ss.getSheetByName("Leads");
  if (!sheet) throw new Error('Sheet "Leads" was not found in: ' + ss.getName());
  const values = sheet.getDataRange().getDisplayValues();
  const headers = values.length ? values[0].map(function (v) { return String(v || "").trim(); }) : [];
  const result = { spreadsheetName: ss.getName(), spreadsheetId: id, sheetName: sheet.getName(), rowCount: Math.max(0, values.length - 1), headers: headers };
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}
