// Bot Zalo: tu dong tra loi + tai video TikTok + lenh quan tri
import fs from "node:fs";
import path from "node:path";
import { ThreadType, TextStyle } from "zca-js";
import { createClient } from "./client.js";
import { loadConfig, reloadConfig, STATE_FILE, DATA_DIR, ROOT } from "./config.js";
import { buildStyled, colorList, sizeList } from "./style.js";
import { matchRule, pickReply } from "./rules.js";
import {downloadTikTok,downloadTikTokPhotos,findTikTokLinks,cleanOldFiles} from "./tiktok.js";
import { ensureDir, log, warn, errStr, nowStr } from "./util.js";

// ---------- state nho (style dang dung) ----------
function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return {};
  }
}
function saveState(s) {
  ensureDir(DATA_DIR);
  fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2), "utf8");
}

// ---------- tien ich ----------
function isAdmin(cfg, ownId, senderId) {
  if (!senderId) return false;
  if (senderId === ownId) return true;
  return (cfg.reply.adminIds || []).map(String).includes(String(senderId));
}

function logLine(cfg, line) {
  const dir = cfg.log.dir;
  ensureDir(dir);
  const file = path.join(dir, `bot-${new Date().toISOString().slice(0, 10)}.log`);
  fs.appendFileSync(file, `[${nowStr()}] ${line}\n`, "utf8");
}

async function main() {
const cfg = loadConfig();
const state = loadState();

if (typeof state.autoReply === "boolean") {
  cfg.reply.enabled = state.autoReply;
}

  const api = await createClient(cfg);

  let ownId = "";
  let ownName = "";
  try {
    const info = await api.fetchAccountInfo();
    ownId = String(info.profile.userId);
    ownName = info.profile.displayName || info.profile.zaloName || "";
    log(`Dang nhap thanh cong: ${ownName} (uid ${ownId})`);
  } catch (e) {
    warn(`Khong lay duoc thong tin tai khoan: ${errStr(e)}`);
  }

  // style hien tai = config + state ghi de
  function currentStyle() {
    const c = cfg.style || {};
    return {
      size: state.size || c.size || "small",
      color: state.color || c.color || "green",
      emoji: state.emoji ?? c.emoji ?? true,
      emojiCount: c.emojiCount ?? 1,
    };
  }

  async function reply(threadId, type, text, { quote = null } = {}) {
    const st = currentStyle();
    const payload = buildStyled(text, st);
    if (quote && cfg.reply.quote) payload.quote = quote;
    return api.sendMessage(payload, threadId, type);
  }

  const lastReplyAt = new Map(); // threadId -> ms
  const spamTasks = new Map();
  async function handleTikTok(threadId, type, url, message) {
    await reply(threadId, type, "Đang tải video, đợi xíu... ⏳", { quote: message.data }).catch(() => {});
    try {
      if (url.includes("/photo/")) {
  const photos = await downloadTikTokPhotos(url);

  if (!photos.length) {
    throw new Error("Khong tim thay anh TikTok");
  }

  await api.sendMessage({
    msg: "",
    attachments: photos
  }, threadId, type);

  return;
}
      const r = await downloadTikTok(url, {
        dir: cfg.tiktok.dir,
        maxDurationSec: cfg.tiktok.maxDurationSec,
        maxFileMb: cfg.tiktok.maxFileMb,
        cookieFile: cfg.tiktok.cookieFile,
      });
      log(`Tai xong: ${r.file} (${r.sizeMb.toFixed(1)} MB)`);
      await api.sendMessage({ msg: "", attachments: r.file }, threadId, type);
      cleanOldFiles(cfg.tiktok.dir, 50);
      logLine(cfg, `tiktok ok thread=${threadId} size=${r.sizeMb.toFixed(1)}MB url=${url}`);
    } catch (e) {
      warn(`Loi tai TikTok: ${errStr(e)}`);
      await reply(threadId, type, `Không tải được video: ${errStr(e)}`, { quote: message.data }).catch(() => {});
      logLine(cfg, `tiktok fail thread=${threadId} url=${url} err=${errStr(e)}`);
    }
  }

  async function handleCommand(threadId, type, text, message, senderId) {
    const prefix = cfg.commands.prefix || "!";
    if (!text.startsWith(prefix)) return false;

    const body = text.slice(prefix.length).trim();
    const [cmdRaw, ...rest] = body.split(/\\s+/);
    const cmd = (cmdRaw || "").toLowerCase();
    const arg = rest.join(" ").trim();
    const admin = isAdmin(cfg, ownId, senderId);

    // Lenh quan tri nay van hoat dong khi bot dang tat.
    if (cmd === "bot") {
      if (!admin) {
        if (state.botEnabled === false) return true;
        await reply(threadId, type, "Chỉ admin mới được bật/tắt bot.", { quote: message.data });
        return true;
      }

      const mode = arg.toLowerCase();
      if (!["on", "off", "status", "bat", "tat"].includes(mode)) {
        await reply(threadId, type, "Sử dụng: !bot on | !bot off | !bot status", { quote: message.data });
        return true;
      }

      if (mode === "on" || mode === "bat") {
        state.botEnabled = true;
        saveState(state);
      } else if (mode === "off" || mode === "tat") {
        state.botEnabled = false;
        saveState(state);
      }

      await reply(
        threadId,
        type,
        `Bot hiện đang: ${state.botEnabled === false ? "TẮT" : "BẬT"}`,
        { quote: message.data }
      );
      return true;
    }

    // Khi bot tat, bo qua moi lenh va tin nhan khac.
    if (state.botEnabled === false) return true;

    // Tu dong tha cam xuc "Duc Dz" cho moi tin nhan co lenh
    try {
      await api.addReaction(
        { rType: 102, source: 6, icon: "Duc" },
        {
          data: {
            msgId: message.data?.msgId,
            cliMsgId: message.data?.cliMsgId
          },
          threadId,
          type
        }
      );
      log("Da tha cam xuc Duc Dz cho lenh: " + message.data?.msgId);
    } catch (e) {
      warn(`Loi tha cam xuc Duc Dz: ${errStr(e)}`);
    }

    switch (cmd) {
      case "help":
      case "menu": {
        const helpImage = [
          path.join(ROOT, "help-menu-small.jpg"),
          path.join(ROOT, "help-menu.jpg"),
        ].find((file) => fs.existsSync(file));

        if (!helpImage) {
          warn("Khong tim thay help-menu-small.jpg hoac help-menu.jpg trong thu muc goc bot.");
          return true;
        }

        await api.sendMessage({ msg: "", attachments: helpImage }, threadId, type);
        return true;
      }
      case "id": {
        await reply(
          threadId,
          type,
          `threadId: ${threadId}\nloại: ${type === ThreadType.Group ? "group" : "user"}\nsenderId: ${senderId}`,
          { quote: message.data },
        );
        return true;
      }
      case "ping": {
        await reply(threadId, type, "pong 🏓", { quote: message.data });
        return true;
      }
      case "tik": {
        if (!arg) {
          await reply(threadId, type, `Dùng: ${prefix}tik <link tiktok>`, { quote: message.data });
          return true;
        }
        await handleTikTok(threadId, type, arg, message);
        return true;
      }
      case "style": {
        if (!admin) {
          await reply(threadId, type, "Chỉ admin dùng được lệnh này.", { quote: message.data });
          return true;
        }
        const v = arg.toLowerCase();
        if (!sizeList().includes(v)) {
          await reply(threadId, type, `Chọn: ${sizeList().join(" | ")}`, { quote: message.data });
          return true;
        }
        state.size = v;
        saveState(state);
        await reply(threadId, type, `Đã đổi cỡ chữ: ${v}`, { quote: message.data });
        return true;
      }
      case "color": {
        if (!admin) {
          await reply(threadId, type, "Chỉ admin dùng được lệnh này.", { quote: message.data });
          return true;
        }
        const v = arg.toLowerCase();
        if (!colorList().includes(v) && v !== "none") {
          await reply(threadId, type, `Chọn: ${colorList().join(" | ")} | none`, { quote: message.data });
          return true;
        }
        state.color = v;
        saveState(state);
        await reply(threadId, type, `Đã đổi màu chữ: ${v}`, { quote: message.data });
        return true;
      }
      case "emoji": {
        if (!admin) {
          await reply(threadId, type, "Chỉ admin dùng được lệnh này.", { quote: message.data });
          return true;
        }
        const v = arg.toLowerCase();
        state.emoji = v === "on" || v === "1" || v === "true";
        saveState(state);
        await reply(threadId, type, `Emoji: ${state.emoji ? "BẬT" : "TẮT"}`, { quote: message.data });
        return true;
      }
        case "auto": {
  if (!admin) {
    await reply(threadId, type, "Chỉ admin dùng được lệnh này.");
    return true;
  }

  const v = arg.toLowerCase();

  if (v !== "on" && v !== "off") {
    await reply(threadId, type, "Sử dụng: !auto on hoặc !auto off");
    return true;
  }

  cfg.reply.enabled = v === "on";
  state.autoReply = cfg.reply.enabled;
  saveState(state);

  await reply(
    threadId,
    type,
    `Tự động trả lời: ${cfg.reply.enabled ? "BẬT" : "TẮT"}`
  );

  return true;
}
case "spam":
case "spamitalic": {
  if (!admin) return true;

  const count = Number(rest[0]);
  const content = rest.slice(1).join(" ").trim();

  if (!Number.isInteger(count) || count < 1 || count > 1000 || !content) {
    await reply(threadId, type, "Sử dụng: !spam <1-3> <nội dung>");
    return true;
  }

  if (spamTasks.has(threadId)) {
    await reply(threadId, type, "Đang gửi. Dùng !stopspam để dừng.");
    return true;
  }

  const task = { stopped: false };
  spamTasks.set(threadId, task);

  const payload = cmd === "spamitalic"
    ? {
        msg: content,
        styles: [{
          start: 0,
          len: content.length,
          st: TextStyle.Italic
        }]
      }
    : content;

  try {
    for (let i = 0; i < count; i++) {
      if (task.stopped) break;

      await api.sendMessage(payload, threadId, type);

      if (i < count - 1) {
        await new Promise(r => setTimeout(r, 500));
      }
    }
  } finally {
    spamTasks.delete(threadId);
  }

  return true;
}

case "stopspam": {
  if (!admin) return true;

  const task = spamTasks.get(threadId);

  if (task) {
    task.stopped = true;
    await reply(threadId, type, "Đã dừng gửi.");
  } else {
    await reply(threadId, type, "Không có tiến trình đang gửi.");
  }

  return true;
}
      case "reload": {
        if (!admin) {
          await reply(threadId, type, "Chỉ admin dùng được lệnh này.", { quote: message.data });
          return true;
        }
        const fresh = reloadConfig();
        Object.keys(fresh).forEach((k) => (cfg[k] = fresh[k]));
        await reply(threadId, type, "Đã nạp lại config.json ✅", { quote: message.data });
        return true;
      }
      default:
        return false;
    }
  }

  api.listener.on("message", async (message) => {
    try {
      const data = message.data || {};
      const threadId = String(message.threadId);
      const type = message.type;
const isSelf = message.isSelf;


let text = "";

if (typeof data.content === "string") {
  text = data.content;
} else if (data.content && typeof data.content === "object") {
  text = [
    data.content.title,
    data.content.description,
    data.content.href
  ].filter(v => typeof v === "string").join(" ");
}

text = text.replace(/!tik\s*(https?:\/\/)/gi, "!tik $1");

if (!text.trim()) return;

log("[MESSAGE] " + text);

      const senderId = String(data.uidFrom || "");
      const senderName = data.dName || data.uidFrom || "";
      const isGroup = type === ThreadType.Group;

      // ---- lenh ----
      if (cfg.commands.enabled && text.trim().startsWith(cfg.commands.prefix || "!")) {
        const handled = await handleCommand(threadId, type, text.trim(), message, senderId);
        if (handled) return;
        // neu khong phai lenh da biet -> coi nhu tin nhan thuong
      }

      // Bot tat: bo qua tin nhan thuong, TikTok va tu dong tra loi.
      // Lenh !bot on da duoc xu ly o phia tren.
      if (state.botEnabled === false) return;

      // ---- auto tai TikTok khi thay link ----
      if (cfg.tiktok.autoDetect) {
        const links = findTikTokLinks(text);
        if (links.length) {
          if (isGroup && !cfg.reply.group) return;
          await handleTikTok(threadId, type, links[0], message);
          return;
        }
      }

      // ---- auto reply ----
      if (!cfg.reply.enabled) return;
      if (!isGroup && cfg.reply.direct === false) return;
      if (isGroup && !cfg.reply.group) return;

      if (isGroup && cfg.reply.groupMentionOnly) {
        const mentions = Array.isArray(data.mentions) ? data.mentions : [];
        const mentioned = mentions.some((m) => String(m.uid) === ownId);
        if (!mentioned) return;
      }

      const cooldownMs = Math.max(0, Number(cfg.reply.cooldownSec || 0)) * 1000;
      const last = lastReplyAt.get(threadId) || 0;
      if (cooldownMs && Date.now() - last < cooldownMs) return;

      const rule = matchRule(text, cfg.reply.rules || []);
      let outText = "";
      if (rule) outText = pickReply(rule);
      else if (cfg.reply.fallback && cfg.reply.fallback.enabled) outText = cfg.reply.fallback.text || "";
      if (!outText) return;

      if (cfg.reply.typing) {
        try {
          await api.sendTypingEvent(threadId, type);
          await new Promise((r) => setTimeout(r, Math.min(3000, Math.max(0, Number(cfg.reply.typingMs || 0)))));
        } catch {
          /* bo qua */
        }
      }

      await reply(threadId, type, outText, { quote: message.data });
      lastReplyAt.set(threadId, Date.now());
      log(`Tra loi ${isGroup ? "nhom" : "riêng"} ${threadId} <- ${senderName}: "${text.slice(0, 40)}"`);
      logLine(cfg, `reply thread=${threadId} from=${senderName} keyword="${text.slice(0, 60)}"`);
    } catch (e) {
      warn(`Loi xu ly tin nhan: ${errStr(e)}`);
    }
  });

  api.listener.on("error", (e) => warn(`Listener error: ${errStr(e)}`));

  api.listener.start();
  log(
    state.botEnabled === false
      ? "Bot dang o che do TAT. Chi nhan lenh quan tri !bot on de bat lai."
      : "Bot dang chay. Cho tin nhan... (Ctrl+C de dung)"
  );

  const shutdown = () => {
    log("Dang dung bot...");
    try {
      api.listener.stop();
    } catch {
      /* ignore */
    }
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((e) => {
  warn(`Bot khong khoi dong duoc: ${errStr(e)}`);
  if (String(e && e.stack).includes("loginQR")) {
    log("Goi y: xoa data/session.json neu session cu bi loi, roi chay lai.");
  }
  process.exit(1);
});
