import { PREVIEW_PERSONALITIES } from '@/lib/countries/profiles';

/**
 * 人格預覽卡。
 * 刻意只透露人格名稱與一句 teaser，不揭露對應國家，維持「想知道自己是哪一種」的動機。
 */
export function PersonalityPreview() {
  return (
    <section className="mt-16">
      <div className="shell">
        <p className="text-[15px] font-bold leading-relaxed text-ink">
          你的旅行方式，其實比你想像中更像你。
        </p>
        <p className="mt-2 text-[13.5px] text-muted">目前已有 8 種旅行人格與對應的國家，你會是哪一種？</p>
      </div>

      <div className="no-scrollbar mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 md:justify-center">
        {PREVIEW_PERSONALITIES.map((item, index) => (
          <article
            key={item.personalityType}
            className="card anim-fade-up flex min-w-[168px] max-w-[190px] shrink-0 snap-center flex-col justify-between p-4"
            style={{ animationDelay: `${0.06 * index}s` }}
          >
            <span
              className="inline-flex size-9 items-center justify-center rounded-[12px] text-[15px] font-bold"
              style={{ background: item.accentSoft, color: item.accent }}
            >
              {index + 1}
            </span>
            <h3 className="mt-4 text-[15.5px] font-bold leading-snug tracking-tight">
              {item.personalityType}
            </h3>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{item.teaser}</p>
          </article>
        ))}

        <article className="anim-fade-up flex min-w-[168px] shrink-0 snap-center items-center justify-center rounded-[var(--radius-card)] border border-dashed border-hairline p-4 text-center">
          <p className="text-[13px] font-medium leading-relaxed text-muted">
            還有 4 種
            <br />
            測完才知道
          </p>
        </article>
      </div>
    </section>
  );
}
