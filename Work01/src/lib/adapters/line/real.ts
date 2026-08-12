import { serverEnv } from '../../config/env';
import type { LineAdapter, LineFriendship, LineLoginResult } from './types';

const AUTHORIZE_ENDPOINT = 'https://access.line.me/oauth2/v2.1/authorize';
const TOKEN_ENDPOINT = 'https://api.line.me/oauth2/v2.1/token';
const PROFILE_ENDPOINT = 'https://api.line.me/v2/profile';
const FRIENDSHIP_ENDPOINT = 'https://api.line.me/friendship/v1/status';

export class LineApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'LineApiError';
  }
}

/** 正式 LINE Login v2.1 實作。channel secret 只在此檔案（Server 端）使用。 */
export const realLineAdapter: LineAdapter = {
  kind: 'real',

  buildAuthorizeUrl({ state, nonce, redirectUri }) {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: serverEnv.lineChannelId,
      redirect_uri: redirectUri,
      state,
      scope: 'profile openid',
      nonce,
      // 讓尚未加好友的使用者在登入流程中就看到加入官方帳號的選項
      bot_prompt: 'aggressive',
    });
    return `${AUTHORIZE_ENDPOINT}?${params.toString()}`;
  },

  async login({ code, redirectUri }): Promise<LineLoginResult> {
    const tokenResponse = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        client_id: serverEnv.lineChannelId,
        client_secret: serverEnv.lineChannelSecret,
      }),
      cache: 'no-store',
    });

    if (!tokenResponse.ok) {
      throw new LineApiError(`token exchange failed: ${await tokenResponse.text()}`, tokenResponse.status);
    }

    const token = (await tokenResponse.json()) as { access_token: string };

    const profileResponse = await fetch(PROFILE_ENDPOINT, {
      headers: { Authorization: `Bearer ${token.access_token}` },
      cache: 'no-store',
    });

    if (!profileResponse.ok) {
      throw new LineApiError(`profile fetch failed: ${await profileResponse.text()}`, profileResponse.status);
    }

    const profile = (await profileResponse.json()) as {
      userId: string;
      displayName: string;
      pictureUrl?: string;
    };

    return {
      accessToken: token.access_token,
      profile: {
        lineUserId: profile.userId,
        displayName: profile.displayName,
        pictureUrl: profile.pictureUrl ?? null,
      },
    };
  },

  async getProfile({ accessToken }) {
    const response = await fetch(PROFILE_ENDPOINT, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    if (!response.ok) {
      throw new LineApiError(`profile fetch failed: ${await response.text()}`, response.status);
    }
    const profile = (await response.json()) as {
      userId: string;
      displayName: string;
      pictureUrl?: string;
    };
    return {
      lineUserId: profile.userId,
      displayName: profile.displayName,
      pictureUrl: profile.pictureUrl ?? null,
    };
  },

  async getFriendship({ accessToken }): Promise<LineFriendship> {
    const response = await fetch(FRIENDSHIP_ENDPOINT, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });

    if (!response.ok) {
      // 未連動官方帳號時 LINE 會回 403；視為「尚未加入」而不是整個流程失敗
      return { friendFlag: false };
    }

    const data = (await response.json()) as { friendFlag: boolean };
    return { friendFlag: Boolean(data.friendFlag) };
  },
};
