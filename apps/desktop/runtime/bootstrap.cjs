const { app } = require('electron');
import('../main.mjs').catch((e) => {
  console.error(e);
  app.exit(1);
});
