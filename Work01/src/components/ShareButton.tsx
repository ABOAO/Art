'use client';

import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { trackEvent } from '@/lib/client/analytics';
import { buildShareFlex, copyText, shareEverywhere } from '@/lib/client/liff';

export interface SharePayload {
  liffId: string;
  /** 帶 Referral Code 的分享連結 */
  url: string;
  text: string;
  imageUrl: string;
  flag: string;
  countryName: string;
  personalityType: string;
  matchPercentage: number;
  accent: string;
}

interface Props extends SharePayload {
  label?: string;
  variant?: 'primary' | 'secondary';
  fullWidth?: boolean;
}

/** 分享：LIFF shareTargetPicker → 系統分享 → 複製連結。 */
export function ShareButton({
  label = '分享給朋友',
  variant = 'primary',
  fullWidth = true,
  ...payload
}: Props) {
  const { toast } = useToast();
  const [pending, setPending] = useState(false);

  const handleShare = useCallback(async () => {
    setPending(true);
    trackEvent('share_click', { payload: { countryCode: payload.countryName } });

    try {
      const result = await shareEverywhere({
        liffId: payload.liffId,
        text: payload.text,
        url: payload.url,
        flex: buildShareFlex({
          flag: payload.flag,
          countryName: payload.countryName,
          personalityType: payload.personalityType,
          matchPercentage: payload.matchPercentage,
          url: payload.url,
          imageUrl: payload.imageUrl,
          accent: payload.accent,
        }),
      });

      if (result.ok) {
        trackEvent('share_success', { payload: { channel: result.channel } });
        toast(result.channel === 'clipboard' ? '已複製分享文字，貼上就能傳給朋友' : '分享成功，謝謝你！', 'success');
      } else if (result.channel !== 'none') {
        // 使用者主動取消，不需要當成錯誤
        toast('已取消分享');
      } else {
        toast('這個瀏覽器不支援分享，請改用複製連結。', 'error');
      }
    } catch {
      toast('分享失敗，請改用複製連結。', 'error');
    } finally {
      setPending(false);
    }
  }, [payload, toast]);

  return (
    <Button variant={variant} size="lg" fullWidth={fullWidth} loading={pending} onClick={handleShare}>
      {label}
    </Button>
  );
}

/** 次要 CTA：複製專屬連結。 */
export function CopyLinkButton({ url }: { url: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    const ok = await copyText(url);
    trackEvent('copy_link', { payload: { ok } });

    if (ok) {
      setCopied(true);
      toast('已複製專屬連結', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      toast('複製失敗，請長按網址手動複製。', 'error');
    }
  }, [toast, url]);

  return (
    <Button variant="secondary" fullWidth onClick={handleCopy}>
      {copied ? '已複製 ✓' : '複製專屬連結'}
    </Button>
  );
}
