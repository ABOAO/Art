import type { PersonalityVector } from '../quiz/dimensions';

export type CountryCode = 'JP' | 'KR' | 'TH' | 'VN' | 'IT' | 'CH' | 'IS' | 'NZ';

export interface CountryProfile {
  code: CountryCode;
  name: string;
  nameEn: string;
  illustrationAlt: string;
  flag: string;
  /** 旅行人格名稱 */
  personalityType: string;
  /** 結果頁 Hero 下方那句戳心的話 */
  hook: string;
  /** 2～3 句人格描述 */
  description: string;
  /** 特徵標籤 */
  traits: string[];
  /** 推薦城市 / 路線 */
  cities: string[];
  /** 適合的季節，結果頁小資訊 */
  bestSeason: string;
  /** 分享用短句 */
  shareLine: string;
  /** 結果頁 Accent Color（HEX） */
  accent: string;
  /** Accent 的淺色版本，用於背景 */
  accentSoft: string;
  /** Hero 漸層第二色 */
  accentDeep: string;
  /** 國家的人格向量（-2 ～ +2） */
  vector: PersonalityVector;
}

export const COUNTRY_PROFILES: CountryProfile[] = [
  {
    code: 'JP',
    illustrationAlt: '京都鴨川畔的木造町家、親水平台與柳樹。',
    name: '日本',
    nameEn: 'Japan',
    flag: '🇯🇵',
    personalityType: '秩序型探索者',
    hook: '你不是不喜歡冒險，只是不喜歡毫無準備的冒險。',
    description:
      '你享受探索，但你的探索是有準備的。你會先看好路線、查好店家營業時間，然後在確定的框架裡，放心地讓自己迷路一下午。日本剛好是這種旅行方式的完成型：秩序讓你安心，細節讓你上癮。',
    traits: ['高計畫', '城市', '文化探索', '適度獨處', '中低冒險'],
    cities: ['東京', '京都', '福岡'],
    bestSeason: '3–4 月櫻花季、10–11 月紅葉季',
    shareLine: '在秩序裡找細節的人，最適合日本。',
    accent: '#C2403A',
    accentSoft: '#FBEDEA',
    accentDeep: '#8C2723',
    vector: { ENV: -1.2, PACE: 0.3, PLAN: 1.7, SOCIAL: -0.6, CULTURE: 1.5, ADVENTURE: -0.4 },
  },
  {
    code: 'KR',
    illustrationAlt: '首爾山坡街道逐漸亮燈，遠方山頂矗立著南山首爾塔。',
    name: '韓國',
    nameEn: 'Korea',
    flag: '🇰🇷',
    personalityType: '都市潮流玩家',
    hook: '你的電力來自人群，安靜太久反而會累。',
    description:
      '你旅行不是為了逃離人群，而是為了跳進更熱鬧的人群裡。你喜歡走在最新的東西旁邊：新開的店、正在紅的音樂、凌晨還亮著的街。首爾的節奏跟你原本的心跳速度幾乎一樣。',
    traits: ['高社交', '高節奏', '都市', '潮流', '娛樂'],
    cities: ['首爾', '釜山'],
    bestSeason: '4–5 月、9–10 月',
    shareLine: '城市越亮，我越有精神。',
    accent: '#7C5CFF',
    accentSoft: '#F0EDFF',
    accentDeep: '#4B32C4',
    vector: { ENV: -1.8, PACE: 1.8, PLAN: 0.2, SOCIAL: 1.8, CULTURE: -1.0, ADVENTURE: -0.3 },
  },
  {
    code: 'TH',
    illustrationAlt: '長尾船駛過曼谷的昭披耶河，對岸是鄭王廟的塔群。',
    name: '泰國',
    nameEn: 'Thailand',
    flag: '🇹🇭',
    personalityType: '隨性生活享樂家',
    hook: '你不需要完美的行程，只需要一個不用趕時間的下午。',
    description:
      '你對旅行的定義很誠實：舒服、好吃、不要有壓力。你不排斥計畫，只是不想被計畫追著跑。泰國讓你用很低的成本，換到很高的生活品質，還有一種「明天再說」的空氣。',
    traits: ['隨性', '享受', '社交', '慢節奏', '舒適'],
    cities: ['曼谷', '清邁', '普吉'],
    bestSeason: '11–2 月乾季',
    shareLine: '把行程交給心情就好。',
    accent: '#E08700',
    accentSoft: '#FDF2DF',
    accentDeep: '#9A5B00',
    vector: { ENV: -0.3, PACE: -1.2, PLAN: -1.5, SOCIAL: 1.2, CULTURE: -0.2, ADVENTURE: -1.2 },
  },
  {
    code: 'VN',
    illustrationAlt: '河內老城區的樹蔭下，黃色店屋前停著單車，旁邊擺著小矮凳。',
    name: '越南',
    nameEn: 'Vietnam',
    flag: '🇻🇳',
    personalityType: '在地冒險探索者',
    hook: '你想看的不是景點，是別人真正的生活。',
    description:
      '你旅行的重點是「在地」。你會坐在路邊的小塑膠椅上吃早餐，會為了一條巷子多走十分鐘。你不怕混亂，甚至覺得混亂裡才有真的東西。越南的密度、氣味與街聲，剛好餵飽你這種好奇心。',
    traits: ['高探索', '隨性', '在地文化', '中高冒險'],
    cities: ['河內', '峴港', '胡志明市'],
    bestSeason: '11–4 月',
    shareLine: '越亂的地方，越多真的東西。',
    accent: '#16A34A',
    accentSoft: '#E8F7ED',
    accentDeep: '#0B6B30',
    vector: { ENV: 0.2, PACE: 0.4, PLAN: -1.4, SOCIAL: 0.8, CULTURE: 1.6, ADVENTURE: 1.2 },
  },
  {
    code: 'IT',
    illustrationAlt: '威尼斯的運河映著陶紅屋瓦，一艘貢多拉停泊在石橋旁。',
    name: '義大利',
    nameEn: 'Italy',
    flag: '🇮🇹',
    personalityType: '浪漫文化漫遊者',
    hook: '你旅行的重點從來不是走多遠，而是待得夠久。',
    description:
      '你喜歡有厚度的地方：有故事的建築、開了三十年的店、上一代人也走過的街。你願意在一個廣場坐上兩小時，只為了看光線變化。義大利把文化、食物和生活感綁在一起，正好是你的節奏。',
    traits: ['慢旅行', '文化', '美食', '城市', '生活感'],
    cities: ['羅馬', '佛羅倫斯', '威尼斯'],
    bestSeason: '4–6 月、9–10 月',
    shareLine: '慢下來，才看得到細節。',
    accent: '#A8543C',
    accentSoft: '#F9EEE9',
    accentDeep: '#70331F',
    vector: { ENV: -1.0, PACE: -1.3, PLAN: 0.4, SOCIAL: 0.4, CULTURE: 2.0, ADVENTURE: -0.6 },
  },
  {
    code: 'CH',
    illustrationAlt: '紅色列車穿過瑞士高山草地，遠方是馬特洪峰。',
    name: '瑞士',
    nameEn: 'Switzerland',
    flag: '🇨🇭',
    personalityType: '精準自然療癒者',
    hook: '你想要的不是刺激，而是一段沒有雜音的時間。',
    description:
      '你對旅行的期待很明確：乾淨、安靜、可預期，而且風景要夠好。你喜歡一切都準時、都在該在的位置，這樣你才能真正放空。瑞士把自然做成了一種精密系統，剛好對上你的兩個需求。',
    traits: ['自然', '計畫', '舒適', '慢旅行', '低社交'],
    cities: ['Lucerne', 'Interlaken', 'Zermatt'],
    bestSeason: '6–9 月健行、12–3 月雪季',
    shareLine: '安靜、準時、風景剛好。',
    accent: '#2563EB',
    accentSoft: '#EAF0FE',
    accentDeep: '#17399B',
    vector: { ENV: 1.7, PACE: -1.4, PLAN: 1.8, SOCIAL: -1.4, CULTURE: 0.2, ADVENTURE: -0.8 },
  },
  {
    code: 'IS',
    illustrationAlt: '冰島南岸的白色海浪拍上黑沙灘，玄武岩海蝕柱立在岸外。',
    name: '冰島',
    nameEn: 'Iceland',
    flag: '🇮🇸',
    personalityType: '極境獨行冒險家',
    hook: '你不是孤僻，你只是在人少的地方才聽得見自己。',
    description:
      '你會被那種「幾乎沒有人」的畫面吸引：空的公路、冒煙的地熱、看不到盡頭的黑沙。你不需要有人陪你驚呼，你自己知道那有多好。冰島是給你這種人準備的地方。',
    traits: ['自然', '獨處', '冒險', '低城市', '探索'],
    cities: ['南岸', 'Golden Circle', '環島 Route 1'],
    bestSeason: '6–8 月永晝、9–3 月極光',
    shareLine: '人越少的地方，我越清醒。',
    accent: '#3E7C8F',
    accentSoft: '#EAF3F6',
    accentDeep: '#22505E',
    vector: { ENV: 2.0, PACE: -0.4, PLAN: 0.6, SOCIAL: -1.8, CULTURE: -0.4, ADVENTURE: 1.8 },
  },
  {
    code: 'NZ',
    illustrationAlt: '紐西蘭南島的公路繞過瓦卡蒂普湖，一輛露營車迎向山脈。',
    name: '紐西蘭',
    nameEn: 'New Zealand',
    flag: '🇳🇿',
    personalityType: '自由自然探索者',
    hook: '你要的自由很具體：一台車、一條路、沒有人催你。',
    description:
      '你喜歡「今天想開到哪就開到哪」的旅行。不用趕、不用排隊、不用跟著別人的節奏，看到漂亮的地方就停下來。紐西蘭把公路、山、湖和露營地連成一整片，讓這種自由變得非常容易實現。',
    traits: ['自然', 'Road Trip', '中高冒險', '自由', '慢節奏'],
    cities: ['Queenstown', 'South Island', 'Auckland'],
    bestSeason: '11–4 月（南半球夏季）',
    shareLine: '一台車，一條路，沒有人催我。',
    accent: '#0E7C66',
    accentSoft: '#E6F5F1',
    accentDeep: '#075143',
    vector: { ENV: 1.8, PACE: -0.8, PLAN: -0.6, SOCIAL: -0.2, CULTURE: -0.6, ADVENTURE: 1.6 },
  },
];

const BY_CODE = new Map<string, CountryProfile>(COUNTRY_PROFILES.map((c) => [c.code, c]));

export function getCountry(code: string | null | undefined): CountryProfile | undefined {
  if (!code) return undefined;
  return BY_CODE.get(code.toUpperCase());
}

/** 找不到時的安全退路，避免結果頁整頁壞掉。 */
export function getCountryOrDefault(code: string | null | undefined): CountryProfile {
  return getCountry(code) ?? COUNTRY_PROFILES[0];
}

/** Landing Page 預覽卡（不完整揭露全部結果） */
export const PREVIEW_PERSONALITIES: Array<{
  personalityType: string;
  teaser: string;
  accent: string;
  accentSoft: string;
}> = [
  {
    personalityType: '秩序型探索者',
    teaser: '行程排得剛好，才敢放心亂走',
    accent: '#C2403A',
    accentSoft: '#FBEDEA',
  },
  {
    personalityType: '都市潮流玩家',
    teaser: '越熱鬧的城市，越有精神',
    accent: '#7C5CFF',
    accentSoft: '#F0EDFF',
  },
  {
    personalityType: '隨性生活享樂家',
    teaser: '不趕行程，只要舒服',
    accent: '#E08700',
    accentSoft: '#FDF2DF',
  },
  {
    personalityType: '極境冒險者',
    teaser: '人越少的地方，越想去',
    accent: '#3E7C8F',
    accentSoft: '#EAF3F6',
  },
];
