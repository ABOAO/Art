export const QUIZ_QUESTIONS = [
    {
        id: 1,
        title: '突然得到完整的一天空閒，你會？',
        options: [
            {
                id: 'A',
                text: '找一家一直很想去的咖啡廳，再隨便走走。',
                effects: { PACE: -2, CULTURE: 1, ADVENTURE: -1 },
            },
            {
                id: 'B',
                text: '馬上搜尋附近有沒有沒去過的地方。',
                effects: { PLAN: -1, ADVENTURE: 2 },
            },
            {
                id: 'C',
                text: '約朋友吃飯、逛街，晚上繼續出去玩。',
                effects: { SOCIAL: 2, ENV: -1, PACE: 1 },
            },
            {
                id: 'D',
                text: '找個人少的地方，什麼都不安排。',
                effects: { ENV: 1, SOCIAL: -2, PACE: -2 },
            },
        ],
    },
    {
        id: 2,
        title: '如果旅行途中突然迷路，你通常會？',
        options: [
            { id: 'A', text: '立刻拿手機確認正確路線。', effects: { PLAN: 2, ADVENTURE: -1 } },
            { id: 'B', text: '反正都來了，就看看附近有什麼。', effects: { PLAN: -2, ADVENTURE: 1 } },
            { id: 'C', text: '直接問當地人。', effects: { SOCIAL: 2 } },
            { id: 'D', text: '其實有點享受迷路。', effects: { ADVENTURE: 2, SOCIAL: -1 } },
        ],
    },
    {
        id: 3,
        title: '朋友揪旅行，哪種情況最讓你受不了？',
        options: [
            { id: 'A', text: '每天起床才討論今天去哪。', effects: { PLAN: 2 } },
            { id: 'B', text: '行程排到每半小時都有事情。', effects: { PACE: -2, PLAN: -1 } },
            { id: 'C', text: '每天只有吃飯、購物。', effects: { ADVENTURE: 2, ENV: 1 } },
            { id: 'D', text: '晚上九點全部人就想回飯店。', effects: { SOCIAL: 2, PACE: 2 } },
        ],
    },
    {
        id: 4,
        title: '哪一種畫面最容易讓你想直接買機票？',
        options: [
            { id: 'A', text: '東京巷弄、霓虹燈、小店。', effects: { ENV: -2, CULTURE: 1 } },
            { id: 'B', text: '街頭、夜市、酒吧、美食。', effects: { SOCIAL: 2, ENV: -1 } },
            { id: 'C', text: '古老城市、教堂、美術館。', effects: { CULTURE: 2, PACE: -1 } },
            { id: 'D', text: '雪山、湖泊、公路、荒野。', effects: { ENV: 2, ADVENTURE: 2 } },
        ],
    },
    {
        id: 5,
        title: '旅行回來，你最希望朋友說？',
        options: [
            { id: 'A', text: '「你怎麼找到這些地方的？」', effects: { CULTURE: 1, ADVENTURE: 1 } },
            { id: 'B', text: '「你的照片也太漂亮了。」', effects: { ENV: 2 } },
            { id: 'C', text: '「感覺你每天都玩超爽。」', effects: { SOCIAL: 2, PACE: 2 } },
            { id: 'D', text: '「感覺你真的有融入當地生活。」', effects: { CULTURE: 2, PACE: -1 } },
        ],
    },
    {
        id: 6,
        title: '你最願意把旅行預算花在哪？',
        options: [
            { id: 'A', text: '住宿一定要舒服。', effects: { ADVENTURE: -2, PLAN: 1 } },
            { id: 'B', text: '吃好吃的。', effects: { CULTURE: 1, SOCIAL: 1 } },
            { id: 'C', text: '體驗平常做不到的事情。', effects: { ADVENTURE: 2 } },
            { id: 'D', text: '不用高級，但希望可以待久一點。', effects: { PACE: -2, PLAN: -1 } },
        ],
    },
    {
        id: 7,
        title: '只能選一種旅行方式，你會選？',
        options: [
            { id: 'A', text: '城市漫遊。', effects: { ENV: -2 } },
            { id: 'B', text: 'Road Trip。', effects: { ENV: 1, ADVENTURE: 2 } },
            { id: 'C', text: '度假村、按摩、吃東西。', effects: { PACE: -2, ADVENTURE: -2 } },
            { id: 'D', text: '搭當地交通，到處亂晃。', effects: { PLAN: -2, CULTURE: 2 } },
        ],
    },
    {
        id: 8,
        title: '同行的人突然說：明天不要照行程走。',
        options: [
            { id: 'A', text: '可以，但今晚至少先決定去哪。', effects: { PLAN: 1 } },
            { id: 'B', text: '好啊，我本來就不想排行程。', effects: { PLAN: -2 } },
            { id: 'C', text: '那乾脆往沒去過的地方走。', effects: { ADVENTURE: 2 } },
            { id: 'D', text: '可以，那找個漂亮地方待一天。', effects: { PACE: -2, ENV: 1 } },
        ],
    },
    {
        id: 9,
        title: '旅行中最容易讓你感到幸福的是？',
        options: [
            { id: 'A', text: '找到只有當地人才知道的小店。', effects: { CULTURE: 2 } },
            { id: 'B', text: '凌晨還和朋友在外面玩。', effects: { SOCIAL: 2, PACE: 2 } },
            { id: 'C', text: '坐著看一個景色很久。', effects: { ENV: 2, PACE: -2 } },
            { id: 'D', text: '跟陌生人發生意料之外的交流。', effects: { SOCIAL: 2, ADVENTURE: 1 } },
        ],
    },
    {
        id: 10,
        title: '旅行最後一天，你最希望自己是什麼感覺？',
        options: [
            { id: 'A', text: '「我還有好多地方沒有探索完。」', effects: { ADVENTURE: 1, CULTURE: 1 } },
            { id: 'B', text: '「這幾天真的玩瘋了。」', effects: { SOCIAL: 2, PACE: 2 } },
            { id: 'C', text: '「我好像重新充完電了。」', effects: { ENV: 1, PACE: -2 } },
            { id: 'D', text: '「我好像去了一趟另一個世界。」', effects: { ADVENTURE: 2, ENV: 1 } },
        ],
    },
];
export const TOTAL_QUESTIONS = QUIZ_QUESTIONS.length;
export function getQuestion(id) {
    return QUIZ_QUESTIONS.find((q) => q.id === id);
}
