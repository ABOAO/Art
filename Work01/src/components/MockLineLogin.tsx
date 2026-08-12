'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/Button';

/**
 * Mock 版 LINE 授權畫面（僅在 NEXT_PUBLIC_LINE_DRIVER=mock 時會被導向）。
 * 行為刻意與正式 LINE Login 一致：帶著 code 與 state 回到 callback。
 * 之後把 driver 改成 real 就會走真正的 LINE，不需要改動任何頁面流程。
 */
export function MockLineLogin() {
  const params = useSearchParams();
  const [lineUserId, setLineUserId] = useState('');

  const state = params.get('state') ?? '';
  const redirectUri = params.get('redirect_uri') ?? '/api/line/callback';

  const buildUrl = useMemo(
    () => (search: Record<string, string>) => {
      const url = new URL(redirectUri, window.location.origin);
      Object.entries(search).forEach(([key, value]) => url.searchParams.set(key, value));
      url.searchParams.set('state', state);
      return url.toString();
    },
    [redirectUri, state],
  );

  return (
    <div className="shell flex min-h-dvh flex-col justify-center py-16">
      <div className="card p-6">
        <p className="inline-flex items-center gap-2 rounded-[var(--radius-pill)] bg-[#FEF6E0] px-3 py-1.5 text-[12px] font-bold text-[#8A6100]">
          開發模式：模擬 LINE 登入
        </p>

        <h1 className="mt-5 text-[20px] font-bold tracking-tight">允許此服務使用你的 LINE 帳號？</h1>
        <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-soft">
          正式環境會由 LINE 提供這個畫面。這裡只是模擬，方便在還沒申請到 Channel 時測試完整流程。
        </p>

        <label className="mt-6 block text-[12.5px] font-bold text-ink-soft" htmlFor="mock-line-user">
          模擬既有使用者（可留空）
        </label>
        <input
          id="mock-line-user"
          value={lineUserId}
          onChange={(event) => setLineUserId(event.target.value.trim())}
          placeholder="例如：Umock1234abcd"
          className="mt-2 w-full rounded-[14px] border border-hairline bg-cream/60 px-4 py-3 text-[14px] outline-none focus:border-brand"
        />
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
          填入既有的 LINE User ID 可以測試「同一帳號只能參加一次」；留空則每次都是新使用者。
        </p>

        <div className="mt-6 space-y-2.5">
          <Button
            variant="line"
            size="lg"
            fullWidth
            onClick={() => {
              window.location.href = buildUrl({ code: lineUserId ? `mock:${lineUserId}` : 'mock:' });
            }}
          >
            允許並繼續
          </Button>
          <Button
            variant="ghost"
            fullWidth
            onClick={() => {
              window.location.href = buildUrl({ error: 'access_denied' });
            }}
          >
            取消
          </Button>
        </div>
      </div>
    </div>
  );
}
