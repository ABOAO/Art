/**
 * 背景裝飾：柔和色塊 + 細微紋理。
 * 不依賴任何外部圖片，因此不會有載入失敗或版面跳動。
 */
export function BackgroundArt({ tone = 'brand' }: { tone?: 'brand' | 'accent' }) {
  const color = tone === 'accent' ? 'var(--accent)' : 'var(--color-brand)';

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div
        className="anim-drift absolute -top-[18%] -right-[22%] size-[68vw] max-w-[420px] rounded-full opacity-[0.16] blur-[2px]"
        style={{ background: `radial-gradient(circle at 30% 30%, ${color}, transparent 70%)` }}
      />
      <div
        className="anim-drift absolute top-[38%] -left-[26%] size-[58vw] max-w-[360px] rounded-full opacity-[0.13]"
        style={{
          background: `radial-gradient(circle at 60% 40%, var(--color-sky), transparent 70%)`,
          animationDelay: '-3.5s',
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.035]"
        style={{
          backgroundImage:
            'radial-gradient(rgb(20 24 31) 0.5px, transparent 0.5px), radial-gradient(rgb(20 24 31) 0.5px, transparent 0.5px)',
          backgroundSize: '22px 22px',
          backgroundPosition: '0 0, 11px 11px',
        }}
      />
    </div>
  );
}
