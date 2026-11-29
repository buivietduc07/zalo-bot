// Dinh dang tin nhan: chu nho / mau / emoji
import { TextStyle } from "zca-js";
import { randomInt } from "./util.js";

export const COLOR_MAP = {
  red: TextStyle.Red,        // do
  orange: TextStyle.Orange,  // cam
  yellow: TextStyle.Yellow,  // vang
  green: TextStyle.Green,    // xanh la
  none: null,                // khong mau
};

export const SIZE_MAP = {
  small: TextStyle.Small,    // chu nho
  big: TextStyle.Big,        // chu lon
  normal: null,              // chu thuong
};

export const EMOJI_POOL = [
  "😀", "😁", "😂", "🤣", "😊", "😍", "😘", "🥰", "😎", "🤗",
  "👍", "👌", "🙏", "🔥", "✨", "💯", "🎉", "❤️", "💚", "💙",
  "🌟", "⚡", "🍀", "🎁", "📌", "✅", "😉", "🤝", "🫶", "😇",
  "🥳", "😴", "🤔", "😅", "💪", "🌈", "🍺", "☕", "🎵", "📷",
];

export function pickEmoji(n = 1) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(EMOJI_POOL[randomInt(0, EMOJI_POOL.length - 1)]);
  return out.join(" ");
}

// Them emoji vao cuoi (hoac dau) tin nhan
export function attachEmoji(text, count = 1, where = "end") {
  if (!count || count <= 0) return text;
  const e = pickEmoji(count);
  if (where === "start") return `${e} ${text}`;
  if (where === "both") return `${e} ${text} ${e}`;
  return `${text} ${e}`;
}

/**
 * Tao payload { msg, styles } cho api.sendMessage
 * @param {string} text  noi dung
 * @param {object} opts  { size, color, emoji, emojiCount, emojiWhere, bold }
 */
export function buildStyled(text, opts = {}) {
  const size = opts.size || "small";
  const color = opts.color || "green";
  const emoji = opts.emoji !== false;
  const emojiCount = opts.emojiCount ?? 1;

  let msg = String(text ?? "");
  if (emoji && !/\p{Extended_Pictographic}/u.test(msg)) msg = attachEmoji(msg, emojiCount, opts.emojiWhere || "end");

  const sts = [];
  if (SIZE_MAP[size]) sts.push(SIZE_MAP[size]);
  if (COLOR_MAP[color]) sts.push(COLOR_MAP[color]);
  if (opts.bold) sts.push(TextStyle.Bold);

  const styles = sts.map((st) => ({ start: 0, len: msg.length, st }));
  return { msg, styles };
}

// Chi dinh dang mot doan con (vi du ten nguoi dung) trong cau
export function buildStyledPartial(parts) {
  // parts: [{ text, style? }]
  let msg = "";
  const styles = [];
  for (const p of parts) {
    const start = msg.length;
    msg += p.text;
    if (p.style) styles.push({ start, len: p.text.length, st: p.style });
  }
  return { msg, styles };
}

export function colorList() {
  return Object.keys(COLOR_MAP).filter((k) => k !== "none");
}

export function sizeList() {
  return Object.keys(SIZE_MAP);
}
