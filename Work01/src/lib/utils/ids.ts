import { randomUUID } from 'node:crypto';
import { serverEnv } from '../config/env';

/** 去掉容易看錯的 0/O/1/I。 */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function randomCode(length = 4): string {
  let out = '';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

/** 例如 ABO9287 */
export function makeReferralCode(): string {
  return `${serverEnv.referralPrefix}${randomCode(4)}`;
}

export function uuid(): string {
  return randomUUID();
}

export function isValidReferralCode(code: string): boolean {
  return /^[A-Z0-9]{4,16}$/.test(code.toUpperCase());
}
