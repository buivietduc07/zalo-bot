// Dang nhap va luu session (quet QR)
import { createClient } from "./client.js";
import { loadConfig } from "./config.js";
import { log, warn, errStr } from "./util.js";

const forceQR = process.argv.includes("--new");

async function main() {
  const cfg = loadConfig();
  const api = await createClient(cfg, { forceQR });
  const info = await api.fetchAccountInfo();
  const p = info.profile || {};
  log(`OK. Tai khoan: ${p.displayName || p.zaloName} (uid ${p.userId})`);
  log(`Session da luu tai: ${cfg.account.sessionFile}`);
  log("Bay gio chay: npm start");
  process.exit(0);
}

main().catch((e) => {
  warn(`Dang nhap that bai: ${errStr(e)}`);
  process.exit(1);
});
