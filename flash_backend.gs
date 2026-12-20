/**
 * FLASH MESSAGE – add to your existing Apps Script project (Code.gs), then
 * Deploy > Manage deployments > (pencil) > Version: New version > Deploy.
 * The /exec URL in config.js stays the same.
 */
function flashGet_() {
  var raw = PropertiesService.getScriptProperties().getProperty('FLASH') || '';
  var f = { enabled: false, title: '', text: '', updatedAt: '' };
  try { if (raw) f = JSON.parse(raw); } catch (e) {}
  return { flash: f };
}

function flashSet_(d) {
  var f = {
    enabled: !!d.enabled,
    title: String(d.title || '').slice(0, 100),
    text: String(d.text || '').slice(0, 1000),
    updatedAt: Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd-MMM-yyyy HH:mm')
  };
  PropertiesService.getScriptProperties().setProperty('FLASH', JSON.stringify(f));
  return { flash: f };
}

/*
 * In your doPost, inside the place where the "action" is routed AFTER the token
 * is verified, add these two lines (use your own admin check and JSON helper):
 *
 *   if (d.action === 'flashGet') return YOUR_JSON_OUTPUT(flashGet_());
 *   if (d.action === 'flashSet') {
 *     if (role !== 'admin') return YOUR_JSON_OUTPUT({ error: 'Admin only' });
 *     return YOUR_JSON_OUTPUT(flashSet_(d));
 *   }
 *
 * (d = parsed request body, role = role of the logged-in token.)
 */
