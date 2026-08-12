import type { Metadata } from 'next';
import { SiteFooter } from '@/components/SiteFooter';
import { publicEnv } from '@/lib/config/env';

export const metadata: Metadata = {
  title: '隱私權政策',
  description: '本活動如何蒐集、使用與保護你的個人資料。',
  alternates: { canonical: '/privacy' },
};

const SECTIONS: Array<{ title: string; body: string[] }> = [
  {
    title: '一、我們蒐集哪些資料',
    body: [
      '測驗作答內容與計算出的人格向量、推薦國家結果。',
      '在你完成 LINE 登入後，取得你的 LINE User ID、顯示名稱與大頭貼網址。',
      '活動相關記錄：邀請關係、抽獎次數、以及頁面瀏覽與點擊等匿名事件。',
      '我們不會蒐集你的電話、地址、身分證號或金融帳戶資訊。',
    ],
  },
  {
    title: '二、我們如何使用這些資料',
    body: [
      '產生並顯示你的測驗結果。',
      '判定抽獎資格、計算邀請成效與發送得獎通知。',
      '以彙總、去識別化的方式分析活動成效，用於改善活動內容。',
    ],
  },
  {
    title: '三、Cookie 與類似技術',
    body: [
      '我們使用必要性 Cookie 記錄你的活動連線（Session）與邀請來源，以確保抽獎資格計算正確。',
      '若你封鎖這些 Cookie，將無法正確累計抽獎資格。',
      '我們可能使用 Google Analytics 4 與 Meta Pixel 等第三方工具衡量廣告成效。',
    ],
  },
  {
    title: '四、資料保存與刪除',
    body: [
      '活動資料將保存至活動結束並完成獎項寄送後 90 天內刪除或去識別化。',
      '你可以透過 LINE 官方帳號與我們聯繫，要求查詢、更正或刪除你的個人資料。',
    ],
  },
  {
    title: '五、資料安全',
    body: [
      '所有資料以加密連線（HTTPS）傳輸，並存放於具備存取控制的資料庫。',
      '存取金鑰僅保存於伺服器端環境變數，不會出現在瀏覽器端程式碼中。',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="min-h-dvh">
      <div className="shell pt-14">
        <p className="text-[13px] font-bold tracking-[0.14em] text-muted">PRIVACY</p>
        <h1 className="mt-2 text-[28px] font-bold tracking-[-0.02em]">隱私權政策</h1>
        <p className="mt-3 text-[13.5px] leading-relaxed text-muted">{publicEnv.campaignName}</p>

        <div className="mt-10 space-y-8">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="text-[16px] font-bold">{section.title}</h2>
              <div className="mt-3 space-y-2">
                {section.body.map((paragraph) => (
                  <p key={paragraph} className="text-[14px] leading-[1.85] text-ink-soft">
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}

          <section>
            <h2 className="text-[16px] font-bold">六、聯絡我們</h2>
            <p className="mt-3 text-[14px] leading-[1.85] text-ink-soft">
              對本政策有任何疑問，請透過活動 LINE 官方帳號（{publicEnv.lineOaId}）與我們聯繫。
            </p>
          </section>
        </div>
      </div>

      <SiteFooter />
    </main>
  );
}
