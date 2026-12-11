import * as crypto from 'crypto';

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%&*';
const ALL = UPPER + LOWER + DIGITS + SYMBOLS;

function pickChar(charset: string): string {
  const index = crypto.randomInt(0, charset.length);
  return charset[index];
}

/**
 * Cryptographically generates a strong temporary password guaranteed to contain
 * uppercase, lowercase, digit, and symbol characters without ambiguous glyphs.
 */
export function generateTemporaryPassword(length = 12): string {
  const safeLength = Math.max(length, 8);
  const chars: string[] = [
    pickChar(UPPER),
    pickChar(LOWER),
    pickChar(DIGITS),
    pickChar(SYMBOLS),
  ];

  while (chars.length < safeLength) {
    chars.push(pickChar(ALL));
  }

  // Fisher-Yates shuffle with crypto.randomInt
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }

  return chars.join('');
}
