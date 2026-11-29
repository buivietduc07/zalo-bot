// Khoi tao client Zalo + cac ham gui tin nhan
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Zalo, ThreadType } from "zca-js";
import { buildStyled } from "./style.js";
import { loadSession, saveSession } from "./session.js";
import { log, warn, ensureDir } from "./util.js";

// Lay kich thuoc anh (de gui anh bang duong dan)
async function imageMetadataGetter(filePath) {
  const size = fs.statSync(filePath).size;
  try {
    const out = execFileSync(
      "ffprobe",
      ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "json", filePath],
      { encoding: "utf8", timeout: 15000 },
    );
    const j = JSON.parse(out);
    const s = (j.streams && j.streams[0]) || {};
    return { width: Number(s.width) || 0, height: Number(s.height) || 0, size };
  } catch {
    return { width: 0, height: 0, size };
  }
}

/**
 * Dang nhap: uu tien session da luu, neu khong co thi quet QR
 * @returns {Promise<import("zca-js").API>}
 */
export async function createClient(cfg, opts = {}) {
  const zalo = new Zalo({
  imageMetadataGetter,
  selfListen: true
});
  const sessionFile = cfg.account.sessionFile;
  const saved = opts.forceQR ? null : loadSession(sessionFile);

  if (saved) {
    try {
      const api = await zalo.login({
        imei: saved.imei,
        userAgent: saved.userAgent,
        cookie: saved.cookie,
        language: "vi",
      });
      log("Dang nhap bang session da luu.");
      return api;
    } catch (e) {
      warn(`Session cu het hieu luc (${e.message}). Chuyen sang quet QR.`);
    }
  }

  const qrFile = path.resolve(cfg.account.qrFile);
  ensureDir(path.dirname(qrFile));
  log(`Dang tao ma QR, file: ${qrFile}`);
  log("Mo file do bang trinh xem anh, roi dung app Zalo tren dien thoai quet.");

  const api = await zalo.loginQR({ qrPath: qrFile, language: "vi" }, (event) => {
    switch (event.type) {
      case 0: // QRCodeGenerated
        event.actions
          .saveToFile(qrFile)
          .then(() => log(`QR moi da luu -> ${qrFile}`))
          .catch(() => {});
        break;
      case 1: // Expired
        warn("Ma QR het han, dang tao lai...");
        event.actions.retry();
        break;
      case 2: // Scanned
        log(`Da quet QR cho tai khoan: ${event.data.display_name || ""}. Bam xac nhan tren dien thoai.`);
        break;
      case 3: // Declined
        warn("Dien thoai tu choi dang nhap. Tao QR moi...");
        event.actions.retry();
        break;
      case 4: // GotLoginInfo
        saveSession(sessionFile, {
          imei: event.data.imei,
          userAgent: event.data.userAgent,
          cookie: event.data.cookie,
          savedAt: new Date().toISOString(),
        });
        log(`Da luu session -> ${sessionFile}`);
        break;
      default:
        break;
    }
  });

  return api;
}

// Gui tin nhan da dinh dang
export async function sendStyled(api, threadId, type, text, styleOpts) {
  const payload = buildStyled(text, styleOpts);
  return api.sendMessage(payload, threadId, type);
}

// Gui file / video / anh tu duong dan
export async function sendFileFromPath(api, threadId, type, filePath, caption = "", styleOpts = {}) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) throw new Error(`Khong tim thay file: ${abs}`);
  const sizeMb = fs.statSync(abs).size / 1024 / 1024;
  if (sizeMb > 100) throw new Error(`File ${sizeMb.toFixed(1)} MB, qua lon de gui (gioi han ~100MB).`);

  if (caption) {
    await sendStyled(api, threadId, type, caption, styleOpts).catch(() => {});
  }
  return api.sendMessage({ msg: "", attachments: abs }, threadId, type);
}

// Gui hieu ung "dang nhap..."
export async function typing(api, threadId, type, ms = 700) {
  try {
    await api.sendTypingEvent(threadId, type);
  } catch {
    return;
  }
  if (ms > 0) await new Promise((r) => setTimeout(r, ms));
}

export { ThreadType };
