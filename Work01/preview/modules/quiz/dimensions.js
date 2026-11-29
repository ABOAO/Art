export const DIMENSIONS = ['ENV', 'PACE', 'PLAN', 'SOCIAL', 'CULTURE', 'ADVENTURE'];
export const DIMENSION_RANGE = 2;
export const DIMENSION_META = {
    ENV: { label: '環境偏好', negative: '都市', positive: '自然', axisLabel: '自然傾向' },
    PACE: { label: '旅行節奏', negative: '慢旅行', positive: '高密度行程', axisLabel: '行程密度' },
    PLAN: { label: '計畫程度', negative: '隨性', positive: '計畫型', axisLabel: '計畫程度' },
    SOCIAL: { label: '社交偏好', negative: '獨處', positive: '社交熱鬧', axisLabel: '社交需求' },
    CULTURE: { label: '文化取向', negative: '潮流娛樂', positive: '歷史文化', axisLabel: '文化探索' },
    ADVENTURE: { label: '冒險程度', negative: '舒適', positive: '冒險探索', axisLabel: '冒險程度' },
};
export function emptyVector() {
    return { ENV: 0, PACE: 0, PLAN: 0, SOCIAL: 0, CULTURE: 0, ADVENTURE: 0 };
}
export function clampToRange(value) {
    return Math.max(-DIMENSION_RANGE, Math.min(DIMENSION_RANGE, value));
}
