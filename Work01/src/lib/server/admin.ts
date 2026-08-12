import { cookies } from 'next/headers';
import { serverEnv } from '../config/env';
import { ADMIN_COOKIE } from './session';

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/** 後台驗證：ADMIN_TOKEN 未設定時一律拒絕，避免正式站被裸奔存取。 */
export async function isAdminRequest(request?: Request): Promise<boolean> {
  if (!serverEnv.adminToken) return false;

  const headerToken = request?.headers.get('x-admin-token');
  if (headerToken && safeEqual(headerToken, serverEnv.adminToken)) return true;

  const jar = await cookies();
  const cookieToken = jar.get(ADMIN_COOKIE)?.value;
  return Boolean(cookieToken && safeEqual(cookieToken, serverEnv.adminToken));
}

export { ADMIN_COOKIE };
