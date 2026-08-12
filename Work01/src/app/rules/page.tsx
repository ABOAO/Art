import type { Metadata } from 'next';
import { SiteFooter } from '@/components/SiteFooter';
import { ButtonLink } from '@/components/ui/Button';
import { publicEnv, serverEnv } from '@/lib/config/env';

export const metadata: Metadata = {
  title: '活動辦法',
  description: '旅行人格測驗抽獎活動辦法、參加資格與注意事項。',
  alternates: { canonical: '/rules' },
};

const SECTIONS: Array<{ title: string; items: string[] }> = [
  {
    title: '一、參加方式',
    items: [
      '完成「旅行人格測驗」全部 10 題。',
      '於結果頁點選「加入 LINE 參加抽獎」，完成 LINE 登入。',
      '加入本活動 LINE 官方帳號好友。',
      '完成以上步驟即可獲得 1 次抽獎資格。',
    ],
  },
  {
    title: '二、好友邀請加碼',
    items: [
      '取得抽獎資格後，系統會配發一組專屬邀請連結。',
      '朋友需透過你的邀請連結進入活動、完成測驗、完成 LINE 登入並加入官方帳號，才算成功邀請。',
      '每成功邀請 1 位朋友，可再獲得 1 次抽獎資格。',
      `每成功邀請滿 ${serverEnv.referralMilestone} 位，額外再獲得 1 次抽獎資格。`,
      '同一位朋友僅計算一次，且僅計入其第一次進入活動時的邀請人。',
    ],
  },
  {
    title: '三、資格認定',
    items: [
      '同一個 LINE 帳號僅能參加一次，並以 LINE User ID 作為唯一識別。',
      '不得邀請自己，亦不得以重複註冊、機器人或其他非正常方式取得抽獎資格。',
      '所有抽獎次數均由系統於後台計算，前端顯示僅供參考。',
      '若經主辦單位判定有異常行為，得取消其抽獎資格且不另行通知。',
    ],
  },
  {
    title: '四、獎項與通知',
    items: [
      '得獎者將於活動結束後，由本活動 LINE 官方帳號以訊息通知。',
      '若因封鎖官方帳號、刪除好友或聯繫不到得獎者，視為棄權。',
      '獎項不得要求轉換、轉讓或折換現金。',
    ],
  },
  {
    title: '五、其他',
    items: [
      '測驗結果僅供娛樂與參考，不構成任何旅遊、消費或投資建議。',
      '主辦單位保留修改、暫停或終止本活動之權利，並將於本頁公告。',
      '參加本活動即視為同意本活動辦法與隱私權政策。',
    ],
  },
];

export default function RulesPage() {
  return (
    <main className="min-h-dvh">
      <div className="shell pt-14">
        <p className="text-[13px] font-bold tracking-[0.14em] text-muted">RULES</p>
        <h1 className="mt-2 text-[28px] font-bold tracking-[-0.02em]">活動辦法</h1>
        <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
          {publicEnv.campaignName}｜LINE 官方帳號：{publicEnv.lineOaId}
        </p>

        <div className="mt-10 space-y-8">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="text-[16px] font-bold">{section.title}</h2>
              <ul className="mt-3 space-y-2">
                {section.items.map((item) => (
                  <li key={item} className="flex gap-2.5 text-[14px] leading-[1.8] text-ink-soft">
                    <span aria-hidden className="mt-[9px] size-[4px] shrink-0 rounded-full bg-hairline" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="mt-12">
          <ButtonLink href="/quiz" fullWidth size="lg">
            開始測驗
          </ButtonLink>
        </div>
      </div>

      <SiteFooter />
    </main>
  );
}
