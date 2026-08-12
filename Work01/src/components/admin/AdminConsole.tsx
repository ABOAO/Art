'use client';

import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { LoadingBlock } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { apiFetch, ApiError, postJson } from '@/lib/client/api';
import type { AdminStats, AdminUserView } from '@/lib/db/types';
import { formatNumber } from '@/lib/utils/cn';

interface RecentUser {
  id: string;
  lineUserId: string | null;
  displayName: string | null;
  referralCode: string;
  referredBy: string | null;
  countryCode: string | null;
  personalityType: string | null;
  lineFriend: boolean;
  ticketCount: number;
  inviteCount: number;
  createdAt: string;
}

interface StatsResponse {
  stats: AdminStats;
  recentUsers: RecentUser[];
}

const TILES: Array<{ key: keyof AdminStats; label: string; suffix?: string }> = [
  { key: 'visitors', label: '總訪客數' },
  { key: 'quizStarts', label: 'Quiz 開始數' },
  { key: 'quizCompletes', label: 'Quiz 完成數' },
  { key: 'completionRate', label: '完成率', suffix: '%' },
  { key: 'lineJoins', label: 'LINE 加入數' },
  { key: 'lineConversionRate', label: 'LINE 轉換率', suffix: '%' },
  { key: 'shares', label: '分享次數' },
  { key: 'referralVisitors', label: 'Referral 造訪' },
  { key: 'referralCompletes', label: 'Referral 完成數' },
  { key: 'avgReferralPerUser', label: '平均 Referral / User' },
  { key: 'totalTickets', label: '目前總抽獎券' },
  { key: 'totalUsers', label: '參加人數' },
];

export function AdminConsole() {
  const { toast } = useToast();
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [token, setToken] = useState('');
  const [data, setData] = useState<StatsResponse | null>(null);
  const [query, setQuery] = useState('');
  const [searchResult, setSearchResult] = useState<AdminUserView | null>(null);
  const [searching, setSearching] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await apiFetch<StatsResponse>('/api/admin/stats');
      setData(next);
      setAuthorized(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setAuthorized(false);
      else {
        setAuthorized(false);
        toast(error instanceof Error ? error.message : '載入失敗', 'error');
      }
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const login = useCallback(async () => {
    try {
      await postJson('/api/admin/login', { token });
      setToken('');
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : '登入失敗', 'error');
    }
  }, [load, toast, token]);

  const search = useCallback(async () => {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const result = await apiFetch<AdminUserView>(`/api/admin/users?q=${encodeURIComponent(query.trim())}`);
      setSearchResult(result);
    } catch (error) {
      setSearchResult(null);
      toast(error instanceof Error ? error.message : '查詢失敗', 'error');
    } finally {
      setSearching(false);
    }
  }, [query, toast]);

  if (authorized === null) return <LoadingBlock label="載入後台…" />;

  if (!authorized) {
    return (
      <div className="card mx-auto mt-16 max-w-[380px] p-6">
        <h1 className="text-[19px] font-bold">活動後台</h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">
          請輸入 ADMIN_TOKEN 以查看活動數據。
        </p>
        <input
          type="password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void login();
          }}
          placeholder="ADMIN_TOKEN"
          className="mt-5 w-full rounded-[14px] border border-hairline bg-cream/60 px-4 py-3 text-[14px] outline-none focus:border-brand"
        />
        <div className="mt-4">
          <Button fullWidth onClick={login}>
            登入
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-[24px] font-bold tracking-[-0.02em]">活動總覽</h1>
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {TILES.map((tile) => {
            const value = data?.stats[tile.key] ?? 0;
            return (
              <div key={tile.key} className="card p-4">
                <p className="text-[12px] font-medium text-muted">{tile.label}</p>
                <p className="mt-2 text-[24px] font-bold tabular-nums tracking-[-0.02em]">
                  {typeof value === 'number' ? formatNumber(value) : value}
                  {tile.suffix && <span className="ml-0.5 text-[14px] text-muted">{tile.suffix}</span>}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-[17px] font-bold">搜尋使用者</h2>
        <p className="mt-1.5 text-[13px] text-muted">支援 LINE User ID、Referral Code 或內部 User ID。</p>

        <div className="mt-4 flex gap-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void search();
            }}
            placeholder="例如 ABO9287"
            className="flex-1 rounded-[14px] border border-hairline bg-paper px-4 py-3 text-[14px] outline-none focus:border-brand"
          />
          <Button onClick={search} loading={searching}>
            查詢
          </Button>
        </div>

        {searchResult && (
          <div className="card mt-4 p-5">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className="text-[17px] font-bold">{searchResult.user.displayName ?? '(未命名)'}</p>
              <p className="text-[12.5px] text-muted">{searchResult.user.lineUserId ?? '未綁定 LINE'}</p>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                { label: 'Referral Code', value: searchResult.user.referralCode },
                { label: '被誰邀請', value: searchResult.user.referredBy ?? '—' },
                { label: '抽獎券', value: String(searchResult.ticketCount) },
                { label: '成功邀請', value: String(searchResult.inviteCount) },
                {
                  label: '測驗結果',
                  value: searchResult.user.countryCode
                    ? `${searchResult.user.countryCode}｜${searchResult.user.personalityType ?? ''}`
                    : '未完成',
                },
                { label: '已加好友', value: searchResult.user.lineFriend ? '是' : '否' },
                {
                  label: '契合度',
                  value: searchResult.quizSession ? `${searchResult.quizSession.matchPercentage}%` : '—',
                },
                { label: '建立時間', value: new Date(searchResult.user.createdAt).toLocaleString('zh-TW') },
              ].map((item) => (
                <div key={item.label}>
                  <dt className="text-[11.5px] text-muted">{item.label}</dt>
                  <dd className="mt-1 text-[13.5px] font-bold break-all">{item.value}</dd>
                </div>
              ))}
            </dl>

            <h3 className="mt-6 text-[13px] font-bold tracking-[0.1em] text-muted">REFERRAL HISTORY</h3>
            {searchResult.referrals.length === 0 ? (
              <p className="mt-2 text-[13px] text-muted">尚無邀請記錄。</p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {searchResult.referrals.map((referral) => (
                  <li key={referral.id} className="flex items-center gap-3 text-[12.5px]">
                    <span
                      className={`rounded-[var(--radius-pill)] px-2 py-0.5 font-bold ${
                        referral.status === 'completed'
                          ? 'bg-brand-soft text-brand-deep'
                          : referral.status === 'pending'
                            ? 'bg-cream-deep text-ink-soft'
                            : 'bg-[#FBEDEA] text-[#8C2723]'
                      }`}
                    >
                      {referral.status}
                    </span>
                    <span className="text-muted break-all">{referral.inviteeUserId ?? '—'}</span>
                    <span className="ml-auto shrink-0 text-muted">
                      {new Date(referral.createdAt).toLocaleString('zh-TW')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-[17px] font-bold">最近參加者</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-hairline text-left text-[11.5px] tracking-wide text-muted">
                <th className="py-2 pr-3 font-medium">暱稱</th>
                <th className="py-2 pr-3 font-medium">Code</th>
                <th className="py-2 pr-3 font-medium">來源</th>
                <th className="py-2 pr-3 font-medium">結果</th>
                <th className="py-2 pr-3 font-medium">好友</th>
                <th className="py-2 pr-3 text-right font-medium">券</th>
                <th className="py-2 pr-3 text-right font-medium">邀請</th>
                <th className="py-2 text-right font-medium">時間</th>
              </tr>
            </thead>
            <tbody>
              {(data?.recentUsers ?? []).map((user) => (
                <tr key={user.id} className="border-b border-hairline/60">
                  <td className="py-2.5 pr-3 font-medium">{user.displayName ?? '—'}</td>
                  <td className="py-2.5 pr-3 tabular-nums">{user.referralCode}</td>
                  <td className="py-2.5 pr-3 text-muted">{user.referredBy ?? '—'}</td>
                  <td className="py-2.5 pr-3">
                    {user.countryCode ? `${user.countryCode}｜${user.personalityType ?? ''}` : '—'}
                  </td>
                  <td className="py-2.5 pr-3">{user.lineFriend ? '✓' : '—'}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums font-bold">{user.ticketCount}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{user.inviteCount}</td>
                  <td className="py-2.5 text-right text-muted">
                    {new Date(user.createdAt).toLocaleDateString('zh-TW')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {(data?.recentUsers ?? []).length === 0 && (
            <p className="py-8 text-center text-[13px] text-muted">還沒有人完成加入。</p>
          )}
        </div>
      </section>
    </div>
  );
}
