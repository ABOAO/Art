export interface LineProfile {
  lineUserId: string;
  displayName: string;
  pictureUrl: string | null;
}

export interface LineLoginResult {
  profile: LineProfile;
  accessToken: string;
}

export interface LineFriendship {
  friendFlag: boolean;
}

/**
 * LINE 相關能力的抽象介面。
 * UI 與 Service 只依賴這個介面，Mock 與正式實作可以直接互換。
 */
export interface LineAdapter {
  readonly kind: 'mock' | 'real';
  /** 產生 LINE Login 授權網址（Server 端組出，channel secret 不外流）。 */
  buildAuthorizeUrl(input: { state: string; nonce: string; redirectUri: string }): string;
  /** 用 authorization code 交換 access token 與使用者 profile。 */
  login(input: { code: string; redirectUri: string }): Promise<LineLoginResult>;
  /**
   * 用 access token 取得 profile。
   * LIFF 流程用：Client 只送 access token，一律由 Server 向 LINE 驗證後才建立資格。
   */
  getProfile(input: { accessToken: string }): Promise<LineProfile>;
  /**
   * 確認使用者是否已加入官方帳號。
   * 正式環境需要 LINE Login channel 與官方帳號連動（liff.getFriendship 亦同）。
   */
  getFriendship(input: { accessToken: string }): Promise<LineFriendship>;
}
