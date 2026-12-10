const { app } = require('electron');
app.disableHardwareAcceleration();
const fs = require('node:fs');
function log(s) {
  if (process.env.NUTRIWAY_QA_LOG) fs.appendFileSync(process.env.NUTRIWAY_QA_LOG, s + '\n');
}
log('QA bootstrap started');
process.on('uncaughtException', (e) => {
  log(String(e.stack || e));
  app.exit(1);
});
import('../desktop-native.mjs').catch((e) => {
  log(String(e.stack || e));
  app.exit(1);
});
