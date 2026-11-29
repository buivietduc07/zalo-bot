// Bo may so khop tu dong tra loi
import { randomInt } from "./util.js";

/**
 * Tim rule khop voi noi dung tin nhan
 * rule: { type: "contains"|"exact"|"regex", match: string|string[], reply: string|string[] }
 */
export function matchRule(text, rules = []) {
  if (!text) return null;
  const raw = String(text);
  const lower = raw.toLowerCase().trim();

  for (const rule of rules) {
    if (!rule || rule.enabled === false) continue;
    const type = rule.type || "contains";
    const patterns = Array.isArray(rule.match) ? rule.match : [rule.match];

    for (const p of patterns) {
      if (p === undefined || p === null || p === "") continue;
      let hit = false;
      if (type === "exact") {
        hit = lower === String(p).toLowerCase().trim();
      } else if (type === "regex") {
        try {
          hit = new RegExp(String(p), rule.flags || "i").test(raw);
        } catch {
          hit = false;
        }
      } else {
        hit = lower.includes(String(p).toLowerCase());
      }
      if (hit) return rule;
    }
  }
  return null;
}

// Lay cau tra loi (ho tro mang -> chon ngau nhien)
export function pickReply(rule) {
  const rep = rule.reply;
  if (Array.isArray(rep)) {
    if (!rep.length) return "";
    return rep[randomInt(0, rep.length - 1)];
  }
  return rep ?? "";
}
