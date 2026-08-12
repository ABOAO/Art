'use client';

const SDK_URL = 'https://static.line-scdn.net/liff/edge/2/sdk.js';

interface LiffFlexMessage {
  type: 'flex';
  altText: string;
  contents: Record<string, unknown>;
}

interface LiffTextMessage {
  type: 'text';
  text: string;
}

type LiffMessage = LiffFlexMessage | LiffTextMessage;

interface LiffSdk {
  init(config: { liffId: string }): Promise<void>;
  isInClient(): boolean;
  isLoggedIn(): boolean;
  login(config?: { redirectUri?: string }): void;
  getAccessToken(): string | null;
  getFriendship(): Promise<{ friendFlag: boolean }>;
  shareTargetPicker(messages: LiffMessage[]): Promise<{ status: string } | void>;
  isApiAvailable(name: string): boolean;
}

declare global {
  interface Window {
    liff?: LiffSdk;
  }
}

let initPromise: Promise<LiffSdk | null> | null = null;

function injectSdk(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${SDK_URL}"]`)) return resolve();
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('liff_sdk_load_failed'));
    document.head.appendChild(script);
  });
}

/**
 * 只有在設定了 LIFF_ID 時才載入 SDK。
 * 站台在 LINE 之外開啟時一律回 null，呼叫端自動走一般網頁流程。
 */
export function getLiff(liffId: string): Promise<LiffSdk | null> {
  if (typeof window === 'undefined' || !liffId) return Promise.resolve(null);

  if (!initPromise) {
    initPromise = (async () => {
      try {
        await injectSdk();
        if (!window.liff) return null;
        await window.liff.init({ liffId });
        return window.liff;
      } catch (error) {
        console.warn('[liff] init failed, fallback to web flow', error);
        return null;
      }
    })();
  }

  return initPromise;
}

export interface ShareResult {
  ok: boolean;
  channel: 'liff' | 'web_share' | 'clipboard' | 'none';
}

/** 分享用的 Flex Message：依使用者結果動態產生漂亮預覽。 */
export function buildShareFlex(input: {
  flag: string;
  countryName: string;
  personalityType: string;
  matchPercentage: number;
  url: string;
  imageUrl: string;
  accent: string;
}): LiffFlexMessage {
  return {
    type: 'flex',
    altText: `我測出最適合我的旅行國家是 ${input.flag} ${input.countryName}！你的會是哪個？`,
    contents: {
      type: 'bubble',
      hero: {
        type: 'image',
        url: input.imageUrl,
        size: 'full',
        aspectRatio: '20:13',
        aspectMode: 'cover',
        action: { type: 'uri', uri: input.url },
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: `${input.flag} ${input.countryName}｜${input.personalityType}`,
            weight: 'bold',
            size: 'lg',
            wrap: true,
          },
          {
            type: 'text',
            text: `旅行契合度 ${input.matchPercentage}%`,
            size: 'sm',
            color: input.accent,
            weight: 'bold',
          },
          {
            type: 'text',
            text: '你的會是哪個？60 秒測出你的命定旅行國家。',
            size: 'sm',
            color: '#6F7A87',
            wrap: true,
            margin: 'md',
          },
        ],
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        contents: [
          {
            type: 'button',
            style: 'primary',
            color: input.accent,
            action: { type: 'uri', label: '開始測驗', uri: input.url },
          },
        ],
      },
    },
  };
}

/**
 * 分享優先順序：
 * LIFF shareTargetPicker → 系統原生分享 → 複製連結
 */
export async function shareEverywhere(input: {
  liffId: string;
  text: string;
  url: string;
  flex?: LiffFlexMessage;
}): Promise<ShareResult> {
  const liff = await getLiff(input.liffId);

  if (liff && liff.isInClient() && liff.isApiAvailable('shareTargetPicker')) {
    try {
      const messages: LiffMessage[] = input.flex
        ? [input.flex]
        : [{ type: 'text', text: `${input.text}` }];
      const result = await liff.shareTargetPicker(messages);
      // 使用者取消時 result 為 null / undefined
      if (result && 'status' in result && result.status === 'success') return { ok: true, channel: 'liff' };
      if (result) return { ok: true, channel: 'liff' };
      return { ok: false, channel: 'liff' };
    } catch (error) {
      console.warn('[liff] shareTargetPicker failed', error);
    }
  }

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ text: input.text, url: input.url });
      return { ok: true, channel: 'web_share' };
    } catch {
      return { ok: false, channel: 'web_share' };
    }
  }

  const copied = await copyText(`${input.text}`);
  return { ok: copied, channel: copied ? 'clipboard' : 'none' };
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 往下走 fallback */
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
