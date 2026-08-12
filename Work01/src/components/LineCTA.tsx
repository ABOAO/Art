'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { postJson } from '@/lib/client/api';
import { trackEvent } from '@/lib/client/analytics';
import { getLiff } from '@/lib/client/liff';

interface Props {
  liffId: string;
  addFriendUrl: string;
  isLoggedIn: boolean;
  isFriend: boolean;
  ticketCount: number;
  countryResult?: string | null;
  /** 登入完成後要回到的頁面 */
  returnTo?: string;
  /** result 頁的說明文案較完整，lottery 頁較精簡 */
  variant?: 'result' | 'lottery';
}

const LINE_ICON = (
  <svg viewBox="0 0 24 24" className="size-[19px]" fill="currentColor" aria-hidden>
    <path d="M12 2.6c-5.24 0-9.5 3.44-9.5 7.68 0 3.82 3.03 7.02 7.12 7.62.28.06.66.19.75.43.08.22.05.56.03.78l-.12.73c-.04.22-.17.85.75.46 1.5-.63 5.5-3.24 7.24-5.24 1.19-1.3 1.73-2.63 1.73-4.78 0-4.24-4.26-7.68-9.5-7.68Zm-3.6 10.2H6.5a.5.5 0 0 1-.5-.5V8.72a.5.5 0 0 1 1 0v3.08h1.4a.5.5 0 0 1 0 1Zm2.1-.5a.5.5 0 0 1-1 0V8.72a.5.5 0 0 1 1 0v3.58Zm4.4 0a.5.5 0 0 1-.9.3l-1.9-2.56v2.26a.5.5 0 0 1-1 0V8.72a.5.5 0 0 1 .9-.3l1.9 2.57V8.72a.5.5 0 0 1 1 0v3.58Zm3.6-2.29a.5.5 0 0 1 0 1h-1.4v.79h1.4a.5.5 0 0 1 0 1H16.6a.5.5 0 0 1-.5-.5V8.72a.5.5 0 0 1 .5-.5h1.9a.5.5 0 0 1 0 1h-1.4v.79h1.4Z" />
  </svg>
);

/** LINE 加好友 + 抽獎資格。LINE 綠只出現在這個 CTA。 */
export function LineCTA({
  liffId,
  addFriendUrl,
  isLoggedIn,
  isFriend,
  ticketCount,
  countryResult,
  returnTo = '/lottery',
  variant = 'result',
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, setPending] = useState(false);

  const startLogin = useCallback(async () => {
    trackEvent('line_cta_click', { countryResult, payload: { variant } });
    setPending(true);

    try {
      // 在 LINE 內開啟（LIFF）時走 access token 流程，不用跳出瀏覽器
      const liff = await getLiff(liffId);
      if (liff && liff.isInClient()) {
        if (!liff.isLoggedIn()) {
          liff.login({ redirectUri: window.location.href });
          return;
        }
        const accessToken = liff.getAccessToken();
        if (accessToken) {
          const result = await postJson<{ isFriend: boolean }>('/api/line/liff', { accessToken });
          if (result.isFriend) {
            trackEvent('line_join_success', { countryResult, payload: { channel: 'liff' } });
            router.replace('/lottery?status=joined');
          } else {
            router.replace('/lottery?status=need_friend');
          }
          router.refresh();
          return;
        }
      }

      // 一般瀏覽器：走 LINE Login redirect
      window.location.href = `/api/line/login?returnTo=${encodeURIComponent(returnTo)}`;
    } catch (error) {
      setPending(false);
      toast(error instanceof Error ? error.message : '無法開始登入，請稍後再試。', 'error');
    }
  }, [countryResult, liffId, returnTo, router, toast, variant]);

  const recheckFriendship = useCallback(async () => {
    setPending(true);
    try {
      const liff = await getLiff(liffId);
      const accessToken = liff?.isInClient() ? liff.getAccessToken() : null;

      const result = await postJson<{ isFriend: boolean; ticketGranted: boolean }>(
        '/api/line/friendship',
        accessToken ? { accessToken } : {},
      );

      if (result.isFriend) {
        trackEvent('line_join_success', { countryResult, payload: { channel: 'recheck' } });
        toast('已確認加入，抽獎資格已入帳 🎟', 'success');
        router.refresh();
      } else {
        toast('還沒偵測到你加入官方帳號，請完成加入後再試一次。', 'error');
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : '確認失敗，請稍後再試。', 'error');
    } finally {
      setPending(false);
    }
  }, [countryResult, liffId, router, toast]);

  /* ① 已取得資格 */
  if (ticketCount > 0) {
    return (
      <div className="card overflow-hidden p-5">
        <p className="text-[16px] font-bold">🎟 已取得 {ticketCount} 次抽獎資格</p>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">
          邀請朋友一起測驗，可以增加抽獎次數。
        </p>
        <div className="mt-5">
          <ButtonLink href="/dashboard" fullWidth size="lg">
            查看我的抽獎機會
          </ButtonLink>
        </div>
      </div>
    );
  }

  /* ② 已登入但還沒加好友 */
  if (isLoggedIn && !isFriend) {
    return (
      <div className="card overflow-hidden p-5">
        <p className="text-[16px] font-bold">最後一步：加入官方帳號</p>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">
          加入之後回到這個頁面，按下「我已加入」就會拿到抽獎資格。
        </p>

        <div className="mt-5 space-y-2.5">
          <ButtonLink
            href={addFriendUrl}
            external
            variant="line"
            size="lg"
            fullWidth
            onClick={() => trackEvent('line_cta_click', { countryResult, payload: { step: 'add_friend' } })}
          >
            {LINE_ICON}
            加入 LINE 官方帳號
          </ButtonLink>

          <Button variant="secondary" fullWidth loading={pending} onClick={recheckFriendship}>
            我已加入，確認資格
          </Button>
        </div>
      </div>
    );
  }

  /* ③ 尚未登入 */
  return (
    <div className="card overflow-hidden p-5">
      <p className="text-[17px] font-bold leading-snug">想讓下一趟旅行真的成行嗎？</p>
      <p className="mt-2.5 text-[14px] leading-relaxed text-ink-soft">
        加入 LINE 官方帳號，即可取得 1 次旅行抽獎資格。
      </p>

      {variant === 'result' && (
        <ul className="mt-4 space-y-1.5 text-[13px] text-muted">
          <li>· 加入後立即獲得 1 次抽獎資格</li>
          <li>· 每成功邀請 1 位朋友再 +1 次</li>
          <li>· 不需填寫個人資料，隨時可以取消追蹤</li>
        </ul>
      )}

      <div className="mt-5">
        <Button variant="line" size="lg" fullWidth loading={pending} onClick={startLogin}>
          {LINE_ICON}
          加入 LINE 參加抽獎
        </Button>
      </div>

      <p className="mt-3 text-center text-[11.5px] text-muted">
        參加即表示同意
        <a href="/rules" className="mx-1 underline underline-offset-2">
          活動辦法
        </a>
        與
        <a href="/privacy" className="mx-1 underline underline-offset-2">
          隱私權政策
        </a>
      </p>
    </div>
  );
}
