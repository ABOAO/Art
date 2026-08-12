'use client';

import { useState } from 'react';
import { trackEvent } from '@/lib/client/analytics';

interface Props {
  /** OG 尺寸的分享圖（朋友在 LINE / FB 看到的預覽） */
  imageUrl: string;
  /** 1080×1920 的限動尺寸 */
  storyImageUrl: string;
  countryName: string;
  personalityType: string;
}

/** 分享預覽卡：讓使用者知道朋友會看到什麼，並可下載限動尺寸圖片。 */
export function ShareResultCard({ imageUrl, storyImageUrl, countryName, personalityType }: Props) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="card overflow-hidden">
      <div className="relative aspect-[1200/630] w-full bg-cream-deep">
        {!loaded && <div className="skeleton absolute inset-0" />}
        {/* 使用原生 img：這張圖由 /api/og 動態產生，不需要 next/image 最佳化 */}
        <img
          src={imageUrl}
          alt={`${countryName}｜${personalityType} 分享圖`}
          className="size-full object-cover transition-opacity duration-500"
          style={{ opacity: loaded ? 1 : 0 }}
          loading="lazy"
          onLoad={() => setLoaded(true)}
        />
      </div>

      <div className="flex items-center justify-between gap-3 p-4">
        <p className="text-[12.5px] leading-relaxed text-muted">朋友在 LINE 收到的預覽長這樣</p>
        <a
          href={storyImageUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent('share_click', { payload: { channel: 'download_story' } })}
          className="shrink-0 rounded-[var(--radius-pill)] border border-hairline px-3.5 py-2 text-[12.5px] font-bold text-ink-soft transition-colors hover:bg-cream-deep/60"
        >
          限動尺寸
        </a>
      </div>
    </div>
  );
}
