// Tai video TikTok bang yt-dlp
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ensureDir } from "./util.js";

const execFileP = promisify(execFile);

export const TIKTOK_RE = /https?:\/\/(?:www\.|m\.|vt\.|vm\.)?tiktok\.com\/[^\s"'<>)\]]+/gi;

export function findTikTokLinks(text = "") {
  const m = String(text).match(TIKTOK_RE);
  if (!m) return [];
  return [...new Set(m.map((u) => u.replace(/[.,;!?]+$/, "")))];
}

/**
 * Tai video TikTok ve may
 * @param {string} url
 * @param {object} opt { dir, maxDurationSec, maxFileMb, cookieFile }
 * @returns {Promise<{file:string, id:string, title:string, sizeMb:number}>}
 */
export async function downloadTikTok(url, opt = {}) {
  const dir = ensureDir(opt.dir || "data/tiktok");
  const args = [
    "--no-playlist",
    "--no-warnings",
    "--no-progress",
    "--restrict-filenames",
    "--merge-output-format",
    "mp4",
    "-f",
    "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b",
    "-o",
    path.join(dir, "%(id)s.%(ext)s"),
    "--print",
    "after_move:filepath",
  ];

  if (opt.maxDurationSec && Number(opt.maxDurationSec) > 0) {
    args.push("--match-filter", `duration<=${Number(opt.maxDurationSec)}`);
  }
  if (opt.maxFileMb && Number(opt.maxFileMb) > 0) {
    args.push("--max-filesize", `${Number(opt.maxFileMb)}M`);
  }
  if (opt.cookieFile && fs.existsSync(opt.cookieFile)) {
    args.push("--cookies", path.resolve(opt.cookieFile));
  }
  args.push(url);

  let stdout = "";
  let stderr = "";
  try {
    const r = await execFileP("yt-dlp", args, { timeout: 300000, maxBuffer: 8 * 1024 * 1024 });
    stdout = r.stdout || "";
    stderr = r.stderr || "";
  } catch (e) {
    stdout = e.stdout || "";
    stderr = e.stderr || e.message || "";
    const tail = String(stderr).split("\n").filter(Boolean).slice(-3).join(" | ");
    throw new Error(`Tai video that bai: ${tail || "khong ro loi"}`);
  }

  const lines = String(stdout)
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s && fs.existsSync(s));

  const file = lines[lines.length - 1];
  if (!file) throw new Error("Tai xong nhung khong tim thay file video.");

  const stat = fs.statSync(file);
  if (!stat.size) throw new Error("File video rong (0 byte).");

  const id = path.basename(file).split(".")[0];
  return {
    file,
    id,
    title: id,
    sizeMb: stat.size / 1024 / 1024,
  };
}

// Don file cu trong thu muc tai (giu lai N file moi nhat)
export function cleanOldFiles(dir, keep = 50) {
  try {
    const files = fs
      .readdirSync(dir)
      .filter((f) => /\.(mp4|webm|m4a)$/i.test(f))
      .map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    for (const x of files.slice(keep)) {
      fs.unlinkSync(path.join(dir, x.f));
    }
  } catch {
    /* ignore */
  }
}
export async function downloadTikTokPhotos(url) {
  const dir = path.resolve(
    "data/tiktok/photos",
    String(Date.now())
  );

  fs.mkdirSync(dir, { recursive: true });

  await execFileP("gallery-dl", [
    "-D",
    dir,
    url
  ], {
    timeout: 120000
  });

  return fs.readdirSync(dir)
    .filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f))
    .map(f => path.join(dir, f));
}
