import type { PublicCountry } from '@/lib/services/resultService';

interface Props {
  country: PublicCountry;
  secondary: PublicCountry;
  secondaryMatchPercentage: number;
}

export function CountryRecommendation({ country, secondary, secondaryMatchPercentage }: Props) {
  return (
    <section className="mt-12">
      <div className="shell">
        <h2 className="text-[13px] font-bold tracking-[0.14em] text-muted">WHERE TO GO</h2>
        <p className="mt-2 text-[15px] font-bold">最適合你的三個地方</p>

        <ul className="mt-4 space-y-2.5">
          {country.cities.map((city, index) => (
            <li key={city} className="card flex items-center gap-4 p-4">
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-[12px] text-[13px] font-bold"
                style={{ background: country.accentSoft, color: country.accentDeep }}
              >
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="text-[15.5px] font-bold">{city}</span>
              <span className="ml-auto text-[12px] text-muted">
                {country.flag} {country.nameEn}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-10">
          <h2 className="text-[13px] font-bold tracking-[0.14em] text-muted">SECOND MATCH</h2>
          <p className="mt-2 text-[15px] font-bold">你的第二旅行人格</p>

          <div
            className="mt-4 overflow-hidden rounded-[var(--radius-card)] border p-5"
            style={{ borderColor: secondary.accentSoft, background: `${secondary.accentSoft}99` }}
          >
            <div className="flex items-center gap-4">
              <span className="text-[40px] leading-none">{secondary.flag}</span>
              <div className="min-w-0">
                <p className="text-[19px] font-bold tracking-tight">
                  {secondary.name}
                  <span className="ml-2 text-[13px] font-bold" style={{ color: secondary.accentDeep }}>
                    {secondaryMatchPercentage}%
                  </span>
                </p>
                <p className="mt-1 truncate text-[13px] font-medium" style={{ color: secondary.accentDeep }}>
                  {secondary.personalityType}
                </p>
              </div>
            </div>
            <p className="mt-4 text-[13.5px] leading-relaxed text-ink-soft">{secondary.hook}</p>
            <p className="mt-3 text-[12.5px] text-muted">推薦：{secondary.cities.join('、')}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
