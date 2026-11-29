import {
  DIMENSIONS,
  DIMENSION_META,
  DIMENSION_RANGE,
  emptyVector,
  type Dimension,
  type PersonalityVector,
} from './dimensions.ts';
import { QUIZ_QUESTIONS, TOTAL_QUESTIONS, type QuizQuestion } from './questions.ts';
import { COUNTRY_PROFILES, type CountryProfile } from '../countries/profiles.ts';

/** answers: { [questionId]: optionId } */
export type QuizAnswers = Record<number, string>;

export interface CountryMatch {
  code: CountryProfile['code'];
  matchPercentage: number;
}

export interface QuizResult {
  personalityVector: PersonalityVector;
  /** 未正規化的原始加總，除錯 / 後台分析用 */
  rawVector: PersonalityVector;
  primary: CountryMatch;
  secondary: CountryMatch;
  /** 全部國家的排名，後台分析用 */
  ranking: CountryMatch[];
  personalityType: string;
  countryCode: CountryProfile['code'];
  matchPercentage: number;
  travelDna: TravelDnaMetric[];
  radar: RadarAxis[];
}

export interface TravelDnaMetric {
  key: string;
  label: string;
  value: number;
}

export interface RadarAxis {
  dimension: Dimension;
  label: string;
  /** 0 ～ 100 */
  value: number;
}

/**
 * 題庫理論上每個維度可累積的最大正 / 負值。
 * 用來把原始加總正規化回 -2 ～ +2，讓題目增減時不需要改動任何魔術數字。
 */
function computeNormalizers(questions: QuizQuestion[]) {
  const maxPositive = emptyVector();
  const maxNegative = emptyVector();

  for (const question of questions) {
    for (const dimension of DIMENSIONS) {
      let best = 0;
      let worst = 0;
      for (const option of question.options) {
        const effect = option.effects[dimension] ?? 0;
        if (effect > best) best = effect;
        if (effect < worst) worst = effect;
      }
      maxPositive[dimension] += best;
      maxNegative[dimension] += Math.abs(worst);
    }
  }

  return { maxPositive, maxNegative };
}

const NORMALIZERS = computeNormalizers(QUIZ_QUESTIONS);

export function isComplete(answers: QuizAnswers): boolean {
  return QUIZ_QUESTIONS.every((q) => typeof answers[q.id] === 'string');
}

export function answeredCount(answers: QuizAnswers): number {
  return QUIZ_QUESTIONS.filter((q) => typeof answers[q.id] === 'string').length;
}

/** 只加總被實際選到的選項，忽略不存在的題號 / 選項，避免被偽造的 payload 打壞。 */
export function accumulate(answers: QuizAnswers): PersonalityVector {
  const raw = emptyVector();

  for (const question of QUIZ_QUESTIONS) {
    const chosenId = answers[question.id];
    if (!chosenId) continue;
    const option = question.options.find((o) => o.id === chosenId);
    if (!option) continue;
    for (const dimension of DIMENSIONS) {
      raw[dimension] += option.effects[dimension] ?? 0;
    }
  }

  return raw;
}

export function normalize(raw: PersonalityVector): PersonalityVector {
  const normalized = emptyVector();

  for (const dimension of DIMENSIONS) {
    const value = raw[dimension];
    const divisor = value >= 0 ? NORMALIZERS.maxPositive[dimension] : NORMALIZERS.maxNegative[dimension];
    normalized[dimension] = divisor === 0 ? 0 : round2((value / divisor) * DIMENSION_RANGE);
  }

  return normalized;
}

const MAX_DISTANCE = Math.sqrt(DIMENSIONS.length * Math.pow(DIMENSION_RANGE * 2, 2));

/** 使用者向量與國家向量的相似度 → 契合百分比。 */
export function similarity(user: PersonalityVector, country: PersonalityVector): number {
  let sum = 0;
  for (const dimension of DIMENSIONS) {
    sum += Math.pow(user[dimension] - country[dimension], 2);
  }
  const distance = Math.sqrt(sum);
  const closeness = 1 - distance / MAX_DISTANCE; // 0 ～ 1

  // 映射到 52 ～ 98，避免出現「你只有 23% 適合這裡」這種傷感情的數字
  return Math.max(52, Math.min(98, Math.round(52 + closeness * 46)));
}

export function rankCountries(user: PersonalityVector): CountryMatch[] {
  return COUNTRY_PROFILES.map((country) => ({
    code: country.code,
    matchPercentage: similarity(user, country.vector),
  }))
    .sort((a, b) => {
      if (b.matchPercentage !== a.matchPercentage) return b.matchPercentage - a.matchPercentage;
      // 分數相同時用固定順序，確保同樣答案永遠得到同樣結果
      return a.code.localeCompare(b.code);
    });
}

/** 0 ～ 100 的顯示分數；sign = -1 代表「越負分越高」（例如城市探索）。 */
function toScore(value: number, sign: 1 | -1 = 1): number {
  return Math.max(8, Math.min(98, Math.round(50 + sign * value * 20)));
}

export function buildTravelDna(vector: PersonalityVector): TravelDnaMetric[] {
  return [
    { key: 'city', label: '城市探索', value: toScore(vector.ENV, -1) },
    { key: 'nature', label: '自然探索', value: toScore(vector.ENV, 1) },
    { key: 'pace', label: '行程密度', value: toScore(vector.PACE, 1) },
    { key: 'plan', label: '計畫程度', value: toScore(vector.PLAN, 1) },
    { key: 'social', label: '社交需求', value: toScore(vector.SOCIAL, 1) },
    { key: 'culture', label: '文化探索', value: toScore(vector.CULTURE, 1) },
    { key: 'adventure', label: '冒險程度', value: toScore(vector.ADVENTURE, 1) },
  ];
}

export function buildRadar(vector: PersonalityVector): RadarAxis[] {
  return DIMENSIONS.map((dimension) => ({
    dimension,
    label: DIMENSION_META[dimension].axisLabel,
    value: toScore(vector[dimension], 1),
  }));
}

/**
 * 完整計分。前後端共用同一份邏輯，但正式資格一律以 Server 計算結果為準。
 */
export function scoreQuiz(answers: QuizAnswers): QuizResult {
  const rawVector = accumulate(answers);
  const personalityVector = normalize(rawVector);
  const ranking = rankCountries(personalityVector);
  const primary = ranking[0];
  const secondary = ranking[1];
  const profile = COUNTRY_PROFILES.find((c) => c.code === primary.code)!;

  return {
    personalityVector,
    rawVector,
    primary,
    secondary,
    ranking,
    personalityType: profile.personalityType,
    countryCode: profile.code,
    matchPercentage: primary.matchPercentage,
    travelDna: buildTravelDna(personalityVector),
    radar: buildRadar(personalityVector),
  };
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export { TOTAL_QUESTIONS };
