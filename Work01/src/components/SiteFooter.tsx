import Link from 'next/link';
import { publicEnv } from '@/lib/config/env';

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-hairline/70 py-10">
      <div className="shell flex flex-col items-center gap-4 text-center">
        <p className="text-[12.5px] leading-relaxed text-muted">
          {publicEnv.campaignName}｜測驗結果僅供娛樂參考，不構成任何旅遊或消費建議。
        </p>
        <nav className="flex items-center gap-5 text-[13px] font-medium text-ink-soft">
          <Link href="/rules" className="hover:text-ink">
            活動辦法
          </Link>
          <span aria-hidden className="text-hairline">
            ·
          </span>
          <Link href="/privacy" className="hover:text-ink">
            隱私權政策
          </Link>
        </nav>
      </div>
    </footer>
  );
}
