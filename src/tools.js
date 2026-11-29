// Tien ich: liet ke ban be / nhom de lay ID
import { createClient } from "./client.js";
import { loadConfig } from "./config.js";
import { warn, errStr, log } from "./util.js";

const cmd = (process.argv[2] || "").toLowerCase();

async function main() {
  const cfg = loadConfig();
  const api = await createClient(cfg);

  if (cmd === "friends" || cmd === "banbe") {
    const list = await api.getAllFriends();
    log(`Co ${list.length} ban be:`);
    for (const u of list) {
      console.log(`${u.userId}\t${u.displayName || u.zaloName}\t${u.phoneNumber || ""}`);
    }
    return;
  }

  if (cmd === "groups" || cmd === "nhom") {
    const res = await api.getAllGroups();
    const ids = Object.keys(res.gridVerMap || {});
    log(`Co ${ids.length} nhom:`);
    for (let i = 0; i < ids.length; i += 40) {
      const chunk = ids.slice(i, i + 40);
      const info = await api.getGroupInfo(chunk);
      for (const gid of chunk) {
        const g = (info.gridInfoMap || {})[gid];
        console.log(`${gid}\t${g ? g.name : "?"}\t${g ? g.totalMember : "?"} thanh vien`);
      }
    }
    return;
  }

  console.log(`Cach dung:
  node src/tools.js friends   # liet ke ban be (id, ten, sdt)
  node src/tools.js groups    # liet ke nhom (id, ten, so thanh vien)`);
}

main().catch((e) => {
  warn(`Loi: ${errStr(e)}`);
  process.exit(1);
});
