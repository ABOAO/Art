import { NextResponse } from 'next/server';
import { serverEnv } from '@/lib/config/env';
import { fail, handleRouteError, ok, readJson } from '@/lib/server/http';
import { ADMIN_COOKIE } from '@/lib/server/session';

export const dynamic = 'force-dynamic';

interface Body {
  token?: string;
}

export async function POST(request: Request) {
  try {
    if (!serverEnv.adminToken) {
      return fail('admin_disabled', '尚未設定 ADMIN_TOKEN，後台已停用。', 403);
    }

    const body = await readJson<Body>(request);
    if ((body.token ?? '') !== serverEnv.adminToken) {
      return fail('invalid_token', '密碼錯誤。', 401);
    }

    const response = ok({ authorized: true });
    (response as NextResponse).cookies.set(ADMIN_COOKIE, serverEnv.adminToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 8,
    });
    return response;
  } catch (error) {
    return handleRouteError('admin/login', error);
  }
}
