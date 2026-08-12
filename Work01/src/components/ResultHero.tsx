import type { PublicCountry } from '@/lib/services/resultService';

interface Props {
  country: PublicCountry;
  matchPercentage: number;
}

/**
 * 結果頁 Hero。進場順序：國旗 → 人格名稱 → Match % → Personality Description
 * （由 data-stagger 控制，避免用 JS 逐項計時）
 */
export function ResultHero({ country, matchPercentage }: Props) {
  return (
    <section className="relative overflow-hidden pt-12 pb-10">
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 -z-10 h-[320px]"
        style={{
          background: `linear-gradient(180deg, ${country.accentSoft} 0%, transparent 100%)`,
        }}
      />
      <div
        aria-hidden
        className="anim-drift absolute -top-[80px] -right-[70px] -z-10 size-[260px] rounded-full opacity-[0.18]"
        style={{ background: `radial-gradient(circle at 35% 35%, ${country.accent}, transparent 70%)` }}
      />

      <div className="shell" data-stagger>
        <p className="text-[13px] font-bold tracking-[0.14em] text-ink-soft/80">你的旅行人格是</p>

        <div className="mt-4 text-[64px] leading-none anim-pop">{country.flag}</div>

        <h1 className="mt-4 text-[clamp(28px,7.6vw,36px)] font-bold leading-[1.24] tracking-[-0.02em]">
          {country.name}
          <span className="mx-2 font-normal text-hairline">｜</span>
          <span style={{ color: country.accent }}>{country.personalityType}</span>
        </h1>

        <div className="mt-5 flex items-center gap-3">
          <span
            className="inline-flex items-center rounded-[var(--radius-pill)] px-4 py-2 text-[15px] font-bold text-white"
            style={{ background: country.accent }}
          >
            旅行契合度 {matchPercentage}%
          </span>
          <span className="text-[12.5px] text-muted">{country.bestSeason}</span>
        </div>

        <blockquote
          className="mt-7 border-l-[3px] pl-4 text-[17px] font-bold leading-[1.65] tracking-[-0.01em]"
          style={{ borderColor: country.accent }}
        >
          {country.hook}
        </blockquote>

        <p className="mt-5 text-[14.5px] leading-[1.85] text-ink-soft">{country.description}</p>

        <ul className="mt-6 flex flex-wrap gap-2">
          {country.traits.map((trait) => (
            <li
              key={trait}
              className="rounded-[var(--radius-pill)] px-3 py-1.5 text-[12.5px] font-bold"
              style={{ background: country.accentSoft, color: country.accentDeep }}
            >
              {trait}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
