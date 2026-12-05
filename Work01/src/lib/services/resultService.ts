import { getCountryOrDefault, type CountryProfile } from '../countries/profiles';
import type { QuizSessionRecord } from '../db/types';
import type { PersonalityVector } from '../quiz/dimensions';
import { buildRadar, buildTravelDna, type RadarAxis, type TravelDnaMetric } from '../quiz/scoring';

/** 結果頁 / 分享圖 / Referral Landing 共用的 View Model。 */
export interface ResultView {
  quizSessionId: string | null;
  country: PublicCountry;
  secondaryCountry: PublicCountry;
  matchPercentage: number;
  secondaryMatchPercentage: number;
  personalityType: string;
  personalityVector: PersonalityVector;
  travelDna: TravelDnaMetric[];
  radar: RadarAxis[];
}

/** 傳到 Client 的國家資料（純資料，可安全序列化）。 */
export interface PublicCountry {
  code: string;
  name: string;
  nameEn: string;
  illustrationAlt: string;
  flag: string;
  personalityType: string;
  hook: string;
  description: string;
  traits: string[];
  cities: string[];
  bestSeason: string;
  shareLine: string;
  accent: string;
  accentSoft: string;
  accentDeep: string;
}

export function toPublicCountry(country: CountryProfile): PublicCountry {
  const { vector: _vector, ...rest } = country;
  return rest;
}

/** 由 quiz_sessions 記錄組出結果頁需要的一切。 */
export function buildResultView(session: QuizSessionRecord): ResultView {
  const country = getCountryOrDefault(session.countryResult);
  const secondary = getCountryOrDefault(session.secondaryCountry);

  return {
    quizSessionId: session.id,
    country: toPublicCountry(country),
    secondaryCountry: toPublicCountry(secondary),
    matchPercentage: session.matchPercentage,
    secondaryMatchPercentage: session.secondaryMatchPercentage,
    personalityType: session.personalityType,
    personalityVector: session.personalityVector,
    travelDna: buildTravelDna(session.personalityVector),
    radar: buildRadar(session.personalityVector),
  };
}

/** 分享文案：依使用者結果動態產生。 */
export function buildShareText(input: {
  country: Pick<PublicCountry, 'flag' | 'name'>;
  personalityType: string;
  url: string;
}): string {
  return [
    `我測出最適合我的旅行國家是 ${input.country.flag} ${input.country.name}！`,
    `旅行人格：${input.personalityType}`,
    '',
    '你的會是哪個？',
    '60 秒測出你的命定旅行國家👇',
    input.url,
  ].join('\n');
}
