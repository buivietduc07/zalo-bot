// Gui tin nhan hang loat (mass send) - co delay, gioi han, dry-run
import fs from "node:fs";
import path from "node:path";
import { ThreadType } from "zca-js";
import { createClient, sendStyled } from "./client.js";
import { loadConfig, DATA_DIR } from "./config.js";
import { ensureDir, log, warn, errStr, randomInt, sleep, spintax, fillTemplate, parseArgs, nowStr } from "./util.js";

const args = parseArgs();

function loadJsonIfExists(file) {
  if (!file) return null;
  const p = path.resolve(file);
  if (!fs.existsSync(p)) throw new Error(`Khong thay file: ${p}`);
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function loadLinesIfExists(file) {
  if (!file) return null;
  const p = path.resolve(file);
  if (!fs.existsSync(p)) throw new Error(`Khong thay file: ${p}`);
  return fs
    .readFileSync(p, "utf8")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

async function getFriends(api) {
  const list = await api.getAllFriends();
  return list.map((u) => ({
    id: String(u.userId),
    name: u.displayName || u.zaloName || String(u.userId),
    phone: u.phoneNumber || "",
    raw: u,
  }));
}

async function getGroups(api) {
  const res = await api.getAllGroups();
  const ids = Object.keys(res.gridVerMap || {});
  if (!ids.length) return [];
  const out = [];
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40);
    try {
      const info = await api.getGroupInfo(chunk);
      const map = info.gridInfoMap || {};
      for (const gid of chunk) {
        const g = map[gid];
        if (g) out.push({ id: String(gid), name: g.name || String(gid), members: g.totalMember || 0, raw: g });
      }
    } catch (e) {
      warn(`Khong lay duoc thong tin ${chunk.length} nhom: ${errStr(e)}`);
    }
  }
  return out;
}

/**
 * Chuyen danh sach target trong config thanh {id, type, name}
 * Ho tro:
 *  - {"type":"user","id":"123"}
 *  - {"type":"group","id":"456"}
 *  - {"type":"friend","name":"Nguyen Van A"}   (khop gan dung)
 *  - {"type":"groupName","name":"Nhom ABC"}
 *  - {"phone":"0900000000"}
 */
async function resolveTargets(api, targets) {
  const out = [];
  const seen = new Set();
  let friends = null;
  let groups = null;

  const push = (t) => {
    const key = `${t.type}:${t.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(t);
  };

  for (const t of targets) {
    if (!t) continue;

    // dang string: "123456789" -> user, "g:123456" -> group
    if (typeof t === "string") {
      if (t.startsWith("g:")) push({ id: t.slice(2), type: ThreadType.Group, name: t });
      else push({ id: t, type: ThreadType.User, name: t });
      continue;
    }

    const kind = (t.type || "").toLowerCase();

    if (kind === "user" && t.id) {
      push({ id: String(t.id), type: ThreadType.User, name: t.name || t.id });
      continue;
    }
    if (kind === "group" && t.id) {
      push({ id: String(t.id), type: ThreadType.Group, name: t.name || t.id });
      continue;
    }
    if (t.phone) {
      try {
        const u = await api.findUser(String(t.phone));
        push({ id: String(u.userId), type: ThreadType.User, name: u.displayName || t.phone });
      } catch (e) {
        warn(`Khong tim thay so ${t.phone}: ${errStr(e)}`);
      }
      continue;
    }
    if (kind === "friend" || (!kind && t.name)) {
      if (!friends) friends = await getFriends(api);
      const q = String(t.name || "").toLowerCase();
      const hit = friends.find((f) => f.name.toLowerCase().includes(q));
      if (hit) push({ id: hit.id, type: ThreadType.User, name: hit.name });
      else warn(`Khong tim thay ban be ten: ${t.name}`);
      continue;
    }
    if (kind === "groupname" || kind === "group_name") {
      if (!groups) groups = await getGroups(api);
      const q = String(t.name || "").toLowerCase();
      const hit = groups.find((g) => g.name.toLowerCase().includes(q));
      if (hit) push({ id: hit.id, type: ThreadType.Group, name: hit.name });
      else warn(`Khong tim thay nhom ten: ${t.name}`);
      continue;
    }

    warn(`Target khong hop le: ${JSON.stringify(t)}`);
  }
  return out;
}

async function main() {
  if (args.help || args.h) {
    console.log(`Cach dung:
  node src/mass.js --targets=targets.json --messages=messages.txt --dry-run
  node src/mass.js --targets=targets.json --messages=messages.txt --send --limit=50

Tuy chon:
  --targets=file.json   danh sach nguoi/nhom can gui
  --messages=file.txt   moi dong 1 noi dung (ho tro {name}, {a|b|c})
  --text="..."          gui 1 cau cho tat ca
  --limit=50            toi da bao nhieu dich
  --delay=4000-9000     nghi ngau nhien giua cac tin (ms)
  --send                gui that (khong co = chay thu)
  --dry-run             ep che do chay thu
  --all-friends         gui cho toan bo ban be`);
    return;
  }

  const cfg = loadConfig();

  const targetFile = args.targets ? loadJsonIfExists(args.targets) : null;
  const msgFile = args.messages ? loadLinesIfExists(args.messages) : null;

  let targets = targetFile || cfg.mass.targets || [];
  let messages = msgFile || cfg.mass.messages || [];
  if (args.text) messages = [String(args.text)];

  if (!messages.length) {
    warn("Chua co noi dung tin nhan. Dung --text=\"...\" hoac --messages=file.txt hoac dien mass.messages trong config.json");
    return;
  }
  if (!targets.length && !args["all-friends"]) {
    warn("Chua co target nao. Dung --targets=file.json hoac --all-friends.");
    return;
  }

  const dryRun = args.send ? false : args["dry-run"] ? true : cfg.mass.dryRun !== false;
  const limit = Number(args.limit || cfg.mass.limitPerRun || 100);

  let delayMin = Number(cfg.mass.delayMinMs || 4000);
  let delayMax = Number(cfg.mass.delayMaxMs || 9000);
  if (args.delay && String(args.delay).includes("-")) {
    const [a, b] = String(args.delay).split("-").map(Number);
    if (Number.isFinite(a)) delayMin = a;
    if (Number.isFinite(b)) delayMax = b;
  }
  if (delayMax < delayMin) delayMax = delayMin;

  const api = await createClient(cfg);

  if (args["all-friends"]) {
    const friends = await getFriends(api);
    targets = friends.map((f) => ({ type: "user", id: f.id, name: f.name }));
    log(`Che do --all-friends: ${targets.length} nguoi.`);
  }

  const resolved = await resolveTargets(api, targets);
  if (!resolved.length) {
    warn("Khong co nguoi/nhom nao de gui.");
    process.exit(1);
  }

  const list = resolved.slice(0, limit);
  log(`Se gui ${list.length}/${resolved.length} dich (gioi han ${limit}). Dry-run: ${dryRun ? "CO (khong gui that)" : "KHONG - gui that!"}`);
  log(`Delay: ${delayMin}-${delayMax}ms, nghi moi ${cfg.mass.batchSize} tin ${Math.round(cfg.mass.batchPauseMs / 1000)}s.`);

  ensureDir(cfg.log.dir || DATA_DIR);
  const logFile = path.join(cfg.log.dir || DATA_DIR, `mass-${Date.now()}.json`);
  const results = [];

  let i = 0;
  for (const t of list) {
    i++;
    const tpl = messages[(i - 1) % messages.length];
    const vars = { name: t.name, thread: t.id, date: nowStr().slice(0, 10), time: nowStr().slice(11), uid: t.id };
    const text = spintax(fillTemplate(tpl, vars));

    if (dryRun) {
      log(`[DRY ${i}/${list.length}] ${t.type === ThreadType.Group ? "NHOM" : "USER"} ${t.name} (${t.id}) -> ${text}`);
      results.push({ ok: true, dryRun: true, target: t.id, name: t.name, text });
    } else {
      try {
        await sendStyled(api, t.id, t.type, text, {
          size: cfg.style.size,
          color: cfg.style.color,
          emoji: cfg.style.emoji,
          emojiCount: cfg.style.emojiCount,
        });
        log(`[OK ${i}/${list.length}] -> ${t.name} (${t.id})`);
        results.push({ ok: true, target: t.id, name: t.name, text, at: new Date().toISOString() });
      } catch (e) {
        warn(`[FAIL ${i}/${list.length}] ${t.name} (${t.id}): ${errStr(e)}`);
        results.push({ ok: false, target: t.id, name: t.name, error: errStr(e), at: new Date().toISOString() });
      }
      if (i % Math.max(1, Number(cfg.mass.batchSize || 20)) === 0 && i < list.length) {
        log(`Nghi ${Math.round(cfg.mass.batchPauseMs / 1000)}s...`);
        await sleep(Number(cfg.mass.batchPauseMs || 60000));
      } else if (i < list.length) {
        await sleep(randomInt(delayMin, delayMax));
      }
    }
  }

  fs.writeFileSync(logFile, JSON.stringify({ dryRun, startedAt: nowStr(), results }, null, 2), "utf8");
  const ok = results.filter((r) => r.ok).length;
  log(`Xong: ${ok}/${results.length} thanh cong. Log: ${logFile}`);
  process.exit(0);
}

main().catch((e) => {
  warn(`Loi: ${errStr(e)}`);
  process.exit(1);
});
