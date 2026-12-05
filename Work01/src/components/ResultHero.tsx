import type { PublicCountry } from '@/lib/services/resultService';

interface Props {
  country: PublicCountry;
  matchPercentage: number;
}

export function ResultHero({ country, matchPercentage }: Props) {
  return (
    <section className="relative overflow-hidden pt-12 pb-10">
      <div className="shell" data-stagger>
        <img
          src={`/art/destination-${country.code}.jpg`}
          alt={country.illustrationAlt}
          width={1200}
          height={800}
          className="mb-6 block w-full rounded-sm"
        />
        <p className="text-[13px] font-bold tracking-[0.14em] text-ink-soft/80">你的旅行人格是</p>

        <h1 className="mt-4 text-[clamp(28px,7.6vw,36px)] font-bold leading-[1.24] tracking-[-0.02em]">
          <span className="whitespace-nowrap">
            <span aria-hidden="true" className="mr-2 align-middle text-[0.7em]">{country.flag}</span>
            {country.name}
          </span>
          <span className="mx-2 font-normal text-hairline">｜</span>
          <span style={{ color: country.accentDeep }}>{country.personalityType}</span>
        </h1>

        <div className="mt-5 flex items-center gap-3">
          <span
            className="inline-flex items-center rounded-[var(--radius-pill)] px-4 py-2 text-[15px] font-bold text-white"
            style={{ background: country.accentDeep }}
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
