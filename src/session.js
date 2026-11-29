// Luu / doc session dang nhap (cookie + imei + userAgent)
import fs from "node:fs";
import path from "node:path";
import { ensureDir } from "./util.js";

export function loadSession(file) {
  try {
    if (!fs.existsSync(file)) return null;
    const raw = fs.readFileSync(file, "utf8");
    const data = JSON.parse(raw);
    if (!data || !data.imei || !data.cookie) return null;
    return data;
  } catch {
    return null;
  }
}

export function saveSession(file, data) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
  try {
    fs.chmodSync(file, 0o600);
  } catch {
    /* ignore */
  }
}

export function clearSession(file) {
  try {
    fs.unlinkSync(file);
    return true;
  } catch {
    return false;
  }
}
