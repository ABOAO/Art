/**
 * 六個人格維度。每個維度的值域為 -2 ～ +2。
 * 答案只影響維度，永遠不直接綁定國家。
 */
export const DIMENSIONS = ['ENV', 'PACE', 'PLAN', 'SOCIAL', 'CULTURE', 'ADVENTURE'] as const;

export type Dimension = (typeof DIMENSIONS)[number];

export type PersonalityVector = Record<Dimension, number>;

export const DIMENSION_RANGE = 2;

/** 每個維度兩極的說明，用於 Travel DNA 與分析動畫。 */
export const DIMENSION_META: Record<
  Dimension,
  { label: string; negative: string; positive: string; axisLabel: string }
> = {
  ENV: { label: '環境偏好', negative: '都市', positive: '自然', axisLabel: '自然傾向' },
  PACE: { label: '旅行節奏', negative: '慢旅行', positive: '高密度行程', axisLabel: '行程密度' },
  PLAN: { label: '計畫程度', negative: '隨性', positive: '計畫型', axisLabel: '計畫程度' },
  SOCIAL: { label: '社交偏好', negative: '獨處', positive: '社交熱鬧', axisLabel: '社交需求' },
  CULTURE: { label: '文化取向', negative: '潮流娛樂', positive: '歷史文化', axisLabel: '文化探索' },
  ADVENTURE: { label: '冒險程度', negative: '舒適', positive: '冒險探索', axisLabel: '冒險程度' },
};

export function emptyVector(): PersonalityVector {
  return { ENV: 0, PACE: 0, PLAN: 0, SOCIAL: 0, CULTURE: 0, ADVENTURE: 0 };
}

export function clampToRange(value: number): number {
  return Math.max(-DIMENSION_RANGE, Math.min(DIMENSION_RANGE, value));
}
