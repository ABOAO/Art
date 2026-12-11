# 旅行人格測驗 × LINE 導流 × 好友推薦抽獎

Mobile First 的互動活動網站：心理測驗 → 旅行人格與命定國家 → 加入 LINE 官方帳號取得抽獎資格 → 專屬 Referral 連結 → 好友完成後邀請人加券，形成 Referral Loop。

**產品原則：心理測驗本身要有趣，抽獎只是第二層誘因。** 首頁不談抽獎，活動從結果頁中段才出現；好友收到分享時，先看到的是「朋友的旅行人格結果」，不是「邀請你抽獎」。

技術：Next.js 15（App Router）+ React 19 + TypeScript + Tailwind CSS 4 + Supabase PostgreSQL，部署於 Vercel。

---

## 作品集靜態入口

從作品集開啟 `Work01/` 可直接完成 10 題測驗、查看結果和推薦城市。此入口在瀏覽器內計分，題庫、國家資料與計分方式和活動網站共用。LINE、抽獎及推薦邀請由下方的 Next.js 活動網站提供。

GitHub Pages 發佈時會從 `src/lib/quiz/` 與 `src/lib/countries/` 重新編譯靜態測驗。在本機修改這些來源後，可在本目錄執行 `npm run build:preview` 並一併提交 `preview/modules/`，讓本機預覽也使用最新內容。Next.js 正式建置同樣會更新靜態模組。

## 快速開始

```bash
npm install
cp .env.example .env.local     # 預設為 memory + mock，不需要任何外部服務即可跑完整流程
npm run dev                    # http://localhost:3000
```

預設設定（`DB_DRIVER=memory`、`NEXT_PUBLIC_LINE_DRIVER=mock`）可以在**還沒申請 LINE Channel、還沒建 Supabase** 的情況下走完整個 Funnel，包含 Referral 與發券。

其他指令：

```bash
npm run build       # 正式建置
npm run start       # 以正式模式啟動
npm run typecheck   # TypeScript 檢查
```

---

## 頁面

| 路徑 | 內容 |
| --- | --- |
| `/` | Landing Page：主標題、人格預覽卡、Social Proof |
| `/quiz` | 10 題測驗，一頁一題、答完自動下一題、可上一題、可恢復進度、支援左右滑動 |
| `/analyzing` | 分析動畫（六項維度依序打勾），同時把答案送到 Server 計分 |
| `/result` | 結果頁：國旗 → 人格 → 契合度 → Hook → Travel DNA 雷達圖 → 推薦城市 → 第二人格 → LINE CTA → 分享 |
| `/lottery` | LINE 加好友與抽獎資格取得 |
| `/dashboard` | Referral Dashboard：抽獎次數、邀請進度、分享、專屬連結 |
| `/r/[code]` | 好友 Referral Landing（先顯示朋友的結果，再引導測驗） |
| `/rules` | 活動辦法 |
| `/privacy` | 隱私權政策 |
| `/admin` | 活動後台（需 `ADMIN_TOKEN`） |
| `/mock/line-login` | 模擬 LINE 授權畫面（僅 mock 模式） |

---

## 人格計算

六個維度，值域 `-2 ～ +2`：

| 維度 | 負向 ←→ 正向 |
| --- | --- |
| `ENV` | 都市 ←→ 自然 |
| `PACE` | 慢旅行 ←→ 高密度行程 |
| `PLAN` | 隨性 ←→ 計畫型 |
| `SOCIAL` | 獨處 ←→ 社交熱鬧 |
| `CULTURE` | 潮流娛樂 ←→ 歷史文化 |
| `ADVENTURE` | 舒適 ←→ 冒險探索 |

流程：答案只影響維度（不綁定國家）→ 依題庫理論極值正規化回 `-2 ～ +2` → 與 8 個 Country Profile Vector 計算加權歐氏距離 → 轉換為契合百分比 → 取第一、第二推薦。

- 題庫：`src/lib/quiz/questions.ts`
- 計分：`src/lib/quiz/scoring.ts`
- 國家設定：`src/lib/countries/profiles.ts`（新增國家只要加一筆 vector 與文案，計分邏輯不需改動）

正規化除數由題庫即時計算，因此**增減題目不需要調整任何魔術數字**。

---

## 架構

```
src/
├── app/                      # 頁面與 API Routes
│   └── api/
│       ├── quiz/complete     # Server 重新計分並寫入 quiz_sessions
│       ├── line/login        # 產生授權網址（state 存 httpOnly cookie）
│       ├── line/callback     # 交換 profile → 建立使用者 → 查證好友 → 發券
│       ├── line/liff         # LIFF：以 access token 由 Server 查證後建立資格
│       ├── line/friendship   # 「我已加入」重新查證好友狀態
│       ├── me                # 前端唯一狀態來源（券數、邀請數、結果）
│       ├── og                # 動態分享圖（OG 1200×630 / 限動 1080×1920）
│       ├── referral/*        # 邀請人公開資訊、造訪記錄
│       ├── analytics         # 前端事件收集
│       └── admin/*           # 後台數據與使用者查詢
├── components/               # LandingHero, QuizCard, QuizProgress, AnalysisLoader,
│                             # ResultHero, TravelDNA, CountryRecommendation, LineCTA,
│                             # LotteryCard, ReferralDashboard, ReferralProgress,
│                             # ShareButton, ShareResultCard …
├── lib/
│   ├── adapters/line/        # mock ↔ real（同一介面，可直接替換）
│   ├── db/                   # memory ↔ supabase（同一 Repository 介面）
│   ├── services/             # quiz / result / line / referral / lottery / analytics / admin
│   ├── server/               # session、appState、http、admin 驗證
│   ├── client/               # api、analytics、liff、quizStorage
│   ├── quiz/、countries/     # 題庫與國家設定
│   └── config/env.ts         # 所有環境變數的單一入口
└── middleware.ts             # 配發 session cookie、記錄 Referral 第一次來源
```

**Mock 不混進 UI**：所有元件只依賴 `Repository` 與 `LineAdapter` 介面。切換到正式服務只需要改環境變數，不需要改任何畫面或元件。

---

## 防作弊

| 機制 | 實作位置 |
| --- | --- |
| LINE User ID 唯一 | `users.line_user_id` unique constraint |
| 同一 LINE User 只能參加一次 | `lineService.completeLineLogin`：既有使用者不重新綁定推薦人、不重複發券 |
| 不能推薦自己 | `referralService.resolveInviter` + DB `referrals_no_self` constraint |
| Referral 只記第一次有效來源 | `middleware.ts`（httpOnly cookie 不覆蓋）+ `upsertSession` |
| 同一 Invitee 不被多人重複計算 | `referrals.invitee_user_id` unique |
| Server-side 驗證推薦 | `completeReferralIfEligible`：需同時滿足來源、首次參加、完成測驗、LINE Login、已加好友 |
| 好友狀態不採信前端 | `verifyFriendshipAndGrant` 一律以 access token 向 LINE API 查證 |
| Ticket 由 Backend 計算 | 券數 = `lottery_tickets` 筆數；發券唯一入口 `lotteryService.grantOnce`，具 idempotency |
| 前端不可修改 ticketCount | 沒有任何寫入 API；`/api/me` 為唯一（唯讀）狀態來源 |

Referral 狀態：`pending` / `completed` / `invalid`。

---

## 上線設定

### 1. Supabase

在 SQL Editor 執行 `supabase/schema.sql`，然後設定：

```
DB_DRIVER=supabase
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=（僅 Server 端，切勿加 NEXT_PUBLIC_ 前綴）
```

所有表格皆已啟用 RLS 且不建立任何 policy，因此只有 service role（Server）能讀寫。

### 2. LINE

在 LINE Developers Console 建立 LINE Login channel，並與官方帳號連動（`liff.getFriendship()` 與 friendship API 需要連動才會回傳正確狀態）。

```
NEXT_PUBLIC_LINE_DRIVER=real
LINE_CHANNEL_ID=
LINE_CHANNEL_SECRET=
LINE_LOGIN_CALLBACK_URL=https://your-domain/api/line/callback
NEXT_PUBLIC_LIFF_ID=            # 有設定才會啟用 shareTargetPicker
NEXT_PUBLIC_LINE_OA_ID=@yourbot
```

Callback URL 需與 Console 內的設定完全一致。LIFF Endpoint URL 建議設為 `https://your-domain/`。

### 3. 其他

```
NEXT_PUBLIC_SITE_URL=https://your-domain     # Referral 連結與 OG image 都以此為基準
SOCIAL_PROOF_BASE=12836                      # 顯示數字 = 基數 + 真實完成數（可隨時調整）
REFERRAL_MILESTONE=5                         # 每邀請幾位額外送 1 張券
ADMIN_TOKEN=（請更換）                        # 未設定則後台停用
NEXT_PUBLIC_GA4_ID= / NEXT_PUBLIC_META_PIXEL_ID=
```

### 4. Vercel

匯入專案 → 設定上述環境變數 → 部署。`middleware.ts` 與 `/api/og`（Edge Runtime）都可直接在 Vercel 執行。

---

## Analytics

事件定義集中於 `src/lib/services/analyticsService.ts`：

`landing_view`、`quiz_start`、`quiz_answer`、`quiz_complete`、`result_view`、`line_cta_click`、`line_join_success`、`share_click`、`share_success`、`referral_visit`、`referral_quiz_complete`、`referral_line_join`、`referral_complete`、`dashboard_view`、`copy_link`

每筆事件都會附上 `sessionId`、`userId`、`countryResult`、`referralCode`、`referredBy`、`timestamp` — 這些欄位一律由 Server 依 cookie 補上，前端無法偽造歸因。同一份事件會同時送往自家資料庫、GA4 與 Meta Pixel（有設定 ID 才載入）。

---

## 分享

1. **LIFF `shareTargetPicker`**（在 LINE 內開啟時）— 發送 Flex Message，含動態產生的預覽圖與「開始測驗」按鈕
2. **`navigator.share`**（一般手機瀏覽器）
3. **複製連結**（桌機或不支援時）

分享圖由 `/api/og` 即時產生，中文使用 Google Fonts 的字元子集（`text=` 參數）載入，因此在 Edge 上也能快速回應；國旗使用 twemoji。`?size=story` 可取得 1080×1920 的限動尺寸。
