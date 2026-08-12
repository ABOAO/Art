import { SiteFooter } from '@/components/SiteFooter';
import { ButtonLink } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <main className="min-h-dvh">
      <div className="shell flex min-h-[70dvh] flex-col justify-center text-center">
        <p className="text-[46px]">🧭</p>
        <h1 className="mt-4 text-[24px] font-bold tracking-[-0.02em]">這個頁面好像迷路了</h1>
        <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">
          連結可能已經失效。要不要先看看自己最適合去哪個國家？
        </p>
        <div className="mx-auto mt-8 w-full max-w-[280px]">
          <ButtonLink href="/" fullWidth size="lg">
            回到首頁
          </ButtonLink>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
