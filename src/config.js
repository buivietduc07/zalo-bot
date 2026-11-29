// Cau hinh: doc config.json + gia tri mac dinh
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { warn } from "./util.js";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DATA_DIR = path.join(ROOT, "data");
export const CONFIG_FILE = path.join(ROOT, "config.json");
export const SESSION_FILE = path.join(DATA_DIR, "session.json");
export const STATE_FILE = path.join(DATA_DIR, "state.json");

export const DEFAULTS = {
  account: {
    sessionFile: SESSION_FILE,
    qrFile: path.join(DATA_DIR, "qr.png"),
  },
  reply: {
    enabled: true,
    direct: true,
    group: false,
    groupMentionOnly: false,
    skipSelf: true,
    cooldownSec: 2,
    typing: true,
    typingMs: 700,
    quote: false,
    adminIds: [],
    rules: [],
    fallback: { enabled: false, text: "" },
  },
  style: {
    size: "small",
    color: "green",
    emoji: true,
    emojiCount: 1,
  },
  commands: {
    enabled: true,
    prefix: "!",
    tiktok: true,
    adminOnly: ["style", "color", "reload"],
  },
  tiktok: {
    autoDetect: true,
    maxDurationSec: 0,
    maxFileMb: 40,
    cookieFile: "",
    dir: path.join(DATA_DIR, "tiktok"),
  },
  mass: {
    delayMinMs: 4000,
    delayMaxMs: 9000,
    batchSize: 20,
    batchPauseMs: 60000,
    limitPerRun: 100,
    dryRun: true,
    targets: [],
    messages: [],
  },
  log: { dir: path.join(DATA_DIR, "logs") },
};

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function deepMerge(base, over) {
  if (!isPlainObject(over)) return base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(over)) {
    if (isPlainObject(v) && isPlainObject(out[k])) out[k] = deepMerge(out[k], v);
    else out[k] = v;
  }
  return out;
}

let cached = null;

export function loadConfig(force = false) {
  if (cached && !force) return cached;
  let userCfg = {};
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      userCfg = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
    } catch (e) {
      warn(`config.json loi cu phap: ${e.message}. Dung cau hinh mac dinh.`);
      userCfg = {};
    }
  }
  cached = deepMerge(DEFAULTS, userCfg);

  // Chuan hoa duong dan: luon tinh tu thu muc project
  const abs = (p) => (p ? path.resolve(ROOT, p) : p);
  cached.account.sessionFile = abs(cached.account.sessionFile);
  cached.account.qrFile = abs(cached.account.qrFile);
  cached.tiktok.dir = abs(cached.tiktok.dir);
  cached.log.dir = abs(cached.log.dir);

  return cached;
}

export function reloadConfig() {
  cached = null;
  return loadConfig(true);
}
