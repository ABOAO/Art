import { DIMENSIONS, DIMENSION_META, DIMENSION_RANGE, emptyVector, } from "./dimensions.js";
import { QUIZ_QUESTIONS, TOTAL_QUESTIONS } from "./questions.js";
import { COUNTRY_PROFILES } from "../countries/profiles.js";
function computeNormalizers(questions) {
    const maxPositive = emptyVector();
    const maxNegative = emptyVector();
    for (const question of questions) {
        for (const dimension of DIMENSIONS) {
            let best = 0;
            let worst = 0;
            for (const option of question.options) {
                const effect = option.effects[dimension] ?? 0;
                if (effect > best)
                    best = effect;
                if (effect < worst)
                    worst = effect;
            }
            maxPositive[dimension] += best;
            maxNegative[dimension] += Math.abs(worst);
        }
    }
    return { maxPositive, maxNegative };
}
const NORMALIZERS = computeNormalizers(QUIZ_QUESTIONS);
export function isComplete(answers) {
    return QUIZ_QUESTIONS.every((q) => typeof answers[q.id] === 'string');
}
export function answeredCount(answers) {
    return QUIZ_QUESTIONS.filter((q) => typeof answers[q.id] === 'string').length;
}
export function accumulate(answers) {
    const raw = emptyVector();
    for (const question of QUIZ_QUESTIONS) {
        const chosenId = answers[question.id];
        if (!chosenId)
            continue;
        const option = question.options.find((o) => o.id === chosenId);
        if (!option)
            continue;
        for (const dimension of DIMENSIONS) {
            raw[dimension] += option.effects[dimension] ?? 0;
        }
    }
    return raw;
}
export function normalize(raw) {
    const normalized = emptyVector();
    for (const dimension of DIMENSIONS) {
        const value = raw[dimension];
        const divisor = value >= 0 ? NORMALIZERS.maxPositive[dimension] : NORMALIZERS.maxNegative[dimension];
        normalized[dimension] = divisor === 0 ? 0 : round2((value / divisor) * DIMENSION_RANGE);
    }
    return normalized;
}
const MAX_DISTANCE = Math.sqrt(DIMENSIONS.length * Math.pow(DIMENSION_RANGE * 2, 2));
export function similarity(user, country) {
    let sum = 0;
    for (const dimension of DIMENSIONS) {
        sum += Math.pow(user[dimension] - country[dimension], 2);
    }
    const distance = Math.sqrt(sum);
    const closeness = 1 - distance / MAX_DISTANCE;
    return Math.max(52, Math.min(98, Math.round(52 + closeness * 46)));
}
export function rankCountries(user) {
    return COUNTRY_PROFILES.map((country) => ({
        code: country.code,
        matchPercentage: similarity(user, country.vector),
    }))
        .sort((a, b) => {
        if (b.matchPercentage !== a.matchPercentage)
            return b.matchPercentage - a.matchPercentage;
        return a.code.localeCompare(b.code);
    });
}
function toScore(value, sign = 1) {
    return Math.max(8, Math.min(98, Math.round(50 + sign * value * 20)));
}
export function buildTravelDna(vector) {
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
export function buildRadar(vector) {
    return DIMENSIONS.map((dimension) => ({
        dimension,
        label: DIMENSION_META[dimension].axisLabel,
        value: toScore(vector[dimension], 1),
    }));
}
export function scoreQuiz(answers) {
    const rawVector = accumulate(answers);
    const personalityVector = normalize(rawVector);
    const ranking = rankCountries(personalityVector);
    const primary = ranking[0];
    const secondary = ranking[1];
    const profile = COUNTRY_PROFILES.find((c) => c.code === primary.code);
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
export function round2(value) {
    return Math.round(value * 100) / 100;
}
export { TOTAL_QUESTIONS };
