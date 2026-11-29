// Tien ich dung chung
import fs from "node:fs";
import path from "node:path";

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function isFile(p) {
  try {
    return fs.statSync(p).isFile() && fs.statSync(p).size > 0;
  } catch {
    return false;
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function nowStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function log(...args) {
  console.log(`[${nowStr()}]`, ...args);
}

export function warn(...args) {
  console.warn(`[${nowStr()}] !`, ...args);
}

export function errStr(e) {
  if (!e) return "unknown";
  return e.message || String(e);
}

// Doc tham so dong lenh dang --key=value / --flag
export function parseArgs(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (const a of argv) {
    if (a.startsWith("--")) {
      const body = a.slice(2);
      const eq = body.indexOf("=");
      if (eq === -1) out[body] = true;
      else out[body.slice(0, eq)] = body.slice(eq + 1);
    } else {
      out._.push(a);
    }
  }
  return out;
}

export function absPath(p) {
  return path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
}

// Spintax: {a|b|c} -> chon ngau nhien
export function spintax(text) {
  let out = text;
  let guard = 0;
  while (/\{[^{}]*\|[^{}]*\}/.test(out) && guard++ < 20) {
    out = out.replace(/\{([^{}]*\|[^{}]*)\}/g, (_, group) => {
      const parts = group.split("|");
      return parts[randomInt(0, parts.length - 1)];
    });
  }
  return out;
}

// Thay {name}, {thread}, {date}, {time}
export function fillTemplate(text, vars = {}) {
  return text.replace(/\{(name|thread|date|time|uid)\}/g, (m, key) => {
    if (key in vars && vars[key] !== undefined && vars[key] !== null) return String(vars[key]);
    return m;
  });
}
