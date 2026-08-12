/**
 * 所有環境變數的單一入口。
 * 沒有 NEXT_PUBLIC_ 前綴的變數只能在 Server 端讀取，切勿在 Client Component 匯入 serverEnv。
 */

function optional(value: string | undefined): string {
  return (value ?? '').trim();
}

function int(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(optional(value), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Client / Server 皆可讀。 */
export const publicEnv = {
  siteUrl: optional(process.env.NEXT_PUBLIC_SITE_URL) || 'http://localhost:3000',
  campaignName: optional(process.env.NEXT_PUBLIC_CAMPAIGN_NAME) || '旅行人格測驗',
  lineDriver: (optional(process.env.NEXT_PUBLIC_LINE_DRIVER) || 'mock') as 'mock' | 'real',
  liffId: optional(process.env.NEXT_PUBLIC_LIFF_ID),
  lineOaId: optional(process.env.NEXT_PUBLIC_LINE_OA_ID) || '@example',
  lineAddFriendUrl: optional(process.env.NEXT_PUBLIC_LINE_ADD_FRIEND_URL),
  ga4Id: optional(process.env.NEXT_PUBLIC_GA4_ID),
  metaPixelId: optional(process.env.NEXT_PUBLIC_META_PIXEL_ID),
};

/** 官方帳號加好友連結：有指定就用指定的，否則由 OA ID 組出。 */
export function lineAddFriendUrl(): string {
  if (publicEnv.lineAddFriendUrl) return publicEnv.lineAddFriendUrl;
  const id = publicEnv.lineOaId.replace(/^@/, '');
  return `https://line.me/R/ti/p/@${id}`;
}

/** 僅限 Server。 */
export const serverEnv = {
  dbDriver: (optional(process.env.DB_DRIVER) || 'memory') as 'memory' | 'supabase',
  supabaseUrl: optional(process.env.SUPABASE_URL),
  supabaseServiceRoleKey: optional(process.env.SUPABASE_SERVICE_ROLE_KEY),
  lineChannelId: optional(process.env.LINE_CHANNEL_ID),
  lineChannelSecret: optional(process.env.LINE_CHANNEL_SECRET),
  lineLoginCallbackUrl:
    optional(process.env.LINE_LOGIN_CALLBACK_URL) ||
    `${publicEnv.siteUrl.replace(/\/$/, '')}/api/line/callback`,
  socialProofBase: int(process.env.SOCIAL_PROOF_BASE, 12836),
  referralPrefix: (optional(process.env.REFERRAL_PREFIX) || 'ABO').toUpperCase(),
  referralMilestone: Math.max(1, int(process.env.REFERRAL_MILESTONE, 5)),
  adminToken: optional(process.env.ADMIN_TOKEN),
};

export function isSupabaseConfigured(): boolean {
  return Boolean(serverEnv.supabaseUrl && serverEnv.supabaseServiceRoleKey);
}

/** LINE 正式模式需要的變數是否齊備。 */
export function isLineConfigured(): boolean {
  return Boolean(serverEnv.lineChannelId && serverEnv.lineChannelSecret);
}

export function absoluteUrl(path = '/'): string {
  const base = publicEnv.siteUrl.replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}
