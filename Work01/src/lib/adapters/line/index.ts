import { isLineConfigured, publicEnv } from '../../config/env';
import { mockLineAdapter } from './mock';
import { realLineAdapter } from './real';
import type { LineAdapter } from './types';

let warned = false;

/** 依環境變數選擇 Mock 或正式 LINE 實作。 */
export function lineAdapter(): LineAdapter {
  if (publicEnv.lineDriver === 'real') {
    if (isLineConfigured()) return realLineAdapter;
    if (!warned) {
      warned = true;
      console.warn('[line] LINE_DRIVER=real 但缺少 LINE_CHANNEL_ID / LINE_CHANNEL_SECRET，已退回 Mock。');
    }
  }
  return mockLineAdapter;
}

export type { LineAdapter, LineFriendship, LineLoginResult, LineProfile } from './types';
