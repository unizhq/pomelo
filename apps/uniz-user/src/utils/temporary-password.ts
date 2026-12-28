import { randomInt } from "crypto";

// No 0/O, 1/l/I: the password is read off a screen and typed by hand.
const SETS = [
  "ABCDEFGHJKLMNPQRSTUVWXYZ",
  "abcdefghijkmnpqrstuvwxyz",
  "23456789",
  "#$%&*+-=?",
];

/** One-time password for a new staff login. Changed at first sign-in. */
export function generateTemporaryPassword(length = 14): string {
  const all = SETS.join("");
  const chars = SETS.map((set) => set[randomInt(set.length)]);
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
