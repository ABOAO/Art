import { randomCode } from '../../utils/ids';
import type { LineAdapter, LineFriendship, LineLoginResult, LineProfile } from './types';

const MOCK_NAMES = ['小珊', 'Ariel', '阿凱', 'Yuki', '子涵', 'Ray', '宥廷', 'Nina'];

/** 同一個 lineUserId 永遠拿到同一個暱稱，方便測試「既有使用者」。 */
function nameFor(lineUserId: string): string {
  let hash = 0;
  for (let i = 0; i < lineUserId.length; i += 1) {
    hash = (hash * 31 + lineUserId.charCodeAt(i)) % 100000;
  }
  return MOCK_NAMES[hash % MOCK_NAMES.length];
}

/**
 * 第一次查詢好友狀態一律回 false，第二次之後才回 true。
 * 這樣在沒有真實 LINE 的情況下，也能完整測到
 * 「登入 → 尚未加好友 → 加入官方帳號 → 我已加入 → 發券」這條路徑。
 */
const globalMock = globalThis as unknown as { __tpqMockFriendChecked?: Set<string> };

function checkedTokens(): Set<string> {
  if (!globalMock.__tpqMockFriendChecked) globalMock.__tpqMockFriendChecked = new Set();
  return globalMock.__tpqMockFriendChecked;
}

/**
 * 尚未取得 LINE Channel 時使用的 Mock 實作。
 * 行為與正式版相同：導向一個假的授權頁 → 帶 code 回 callback → 交換出 profile。
 * 因此之後只要把 NEXT_PUBLIC_LINE_DRIVER 改成 real，流程完全不需要改。
 */
export const mockLineAdapter: LineAdapter = {
  kind: 'mock',

  buildAuthorizeUrl({ state, redirectUri }) {
    const params = new URLSearchParams({ state, redirect_uri: redirectUri });
    // 回傳相對路徑，交給呼叫端接上目前 origin
    return `/mock/line-login?${params.toString()}`;
  },

  async login({ code }) {
    // mock code 格式：mock:<lineUserId>，沒有帶就隨機產生一個新使用者
    const provided = code.startsWith('mock:') ? code.slice(5) : '';
    const lineUserId = provided || `Umock${randomCode(10).toLowerCase()}`;

    const result: LineLoginResult = {
      profile: { lineUserId, displayName: nameFor(lineUserId), pictureUrl: null },
      accessToken: `mock-token-${lineUserId}`,
    };
    return result;
  },

  async getProfile({ accessToken }): Promise<LineProfile> {
    const lineUserId = accessToken.startsWith('mock-token-')
      ? accessToken.slice('mock-token-'.length)
      : `Umock${randomCode(10).toLowerCase()}`;
    return { lineUserId, displayName: nameFor(lineUserId), pictureUrl: null };
  },

  async getFriendship({ accessToken }): Promise<LineFriendship> {
    const seen = checkedTokens();
    if (!seen.has(accessToken)) {
      seen.add(accessToken);
      return { friendFlag: false };
    }
    return { friendFlag: true };
  },
};
