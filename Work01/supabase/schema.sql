-- ============================================================
-- 旅行心理測驗 × LINE 導流 × 好友推薦抽獎
-- Supabase / PostgreSQL schema
--
-- 使用方式：在 Supabase SQL Editor 直接執行本檔。
-- 所有寫入都經由 Server 端 service role key，前端無法直接存取。
-- ============================================================

create extension if not exists "pgcrypto";

-- ── sessions：每位訪客的瀏覽器連線（由 middleware 配發） ────
create table if not exists public.sessions (
  id          uuid primary key,
  user_id     uuid,
  -- Referral 只記第一次有效來源
  referred_by text,
  created_at  timestamptz not null default now()
);

-- ── users：參加者 ──────────────────────────────────────────
create table if not exists public.users (
  id                 uuid primary key default gen_random_uuid(),
  -- LINE User ID 唯一：同一個 LINE 帳號只能參加一次
  line_user_id       text unique,
  display_name       text,
  picture_url        text,
  personality_type   text,
  country_code       text,
  personality_vector jsonb,
  -- 最近一次 quiz_sessions.id
  quiz_result        uuid,
  referral_code      text not null unique,
  referred_by        text,
  line_friend        boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists users_referred_by_idx on public.users (referred_by);
create index if not exists users_created_at_idx on public.users (created_at desc);

alter table public.sessions
  add constraint sessions_user_id_fkey
  foreign key (user_id) references public.users (id) on delete set null
  not valid;

-- ── quiz_sessions：每一次完成的測驗 ────────────────────────
create table if not exists public.quiz_sessions (
  id                         uuid primary key default gen_random_uuid(),
  -- 匿名作答時為 null，LINE Login 後補上
  user_id                    uuid references public.users (id) on delete set null,
  session_id                 uuid not null,
  answers                    jsonb not null,
  personality_vector         jsonb not null,
  country_result             text not null,
  match_percentage           integer not null,
  secondary_country          text not null,
  secondary_match_percentage integer not null,
  personality_type           text not null,
  referred_by                text,
  created_at                 timestamptz not null default now()
);

create index if not exists quiz_sessions_session_idx on public.quiz_sessions (session_id, created_at desc);
create index if not exists quiz_sessions_user_idx on public.quiz_sessions (user_id, created_at desc);

-- ── referrals：推薦關係 ────────────────────────────────────
create table if not exists public.referrals (
  id              uuid primary key default gen_random_uuid(),
  inviter_user_id uuid not null references public.users (id) on delete cascade,
  -- 每位被邀請人最多只有一筆，因此不可能被多人重複計算
  invitee_user_id uuid unique references public.users (id) on delete cascade,
  referral_code   text not null,
  status          text not null default 'pending' check (status in ('pending', 'completed', 'invalid')),
  created_at      timestamptz not null default now(),
  completed_at    timestamptz,
  -- 不能推薦自己
  constraint referrals_no_self check (inviter_user_id <> invitee_user_id)
);

create index if not exists referrals_inviter_idx on public.referrals (inviter_user_id, status);

-- ── lottery_tickets：抽獎券（唯一的資格來源） ──────────────
create table if not exists public.lottery_tickets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  source      text not null check (source in ('line_join', 'referral', 'bonus', 'campaign')),
  -- referral / bonus 來源記錄觸發它的被邀請人，用於去重與稽核
  ref_user_id text,
  created_at  timestamptz not null default now()
);

create index if not exists lottery_tickets_user_idx on public.lottery_tickets (user_id);

-- 同一組 (user, source, ref) 只能發一張券 → 重複呼叫也不會重複發放
create unique index if not exists lottery_tickets_dedupe_idx
  on public.lottery_tickets (user_id, source, coalesce(ref_user_id, ''));

-- ── analytics_events ──────────────────────────────────────
create table if not exists public.analytics_events (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  session_id     uuid,
  user_id        uuid,
  country_result text,
  referral_code  text,
  referred_by    text,
  payload        jsonb,
  timestamp      timestamptz not null default now()
);

create index if not exists analytics_events_name_idx on public.analytics_events (name);
create index if not exists analytics_events_time_idx on public.analytics_events ("timestamp" desc);

-- ── RLS：一律關閉匿名存取，只允許 service role ─────────────
alter table public.sessions enable row level security;
alter table public.users enable row level security;
alter table public.quiz_sessions enable row level security;
alter table public.referrals enable row level security;
alter table public.lottery_tickets enable row level security;
alter table public.analytics_events enable row level security;

-- 不建立任何 policy：anon / authenticated 均無法讀寫，
-- service role key 會繞過 RLS，因此只有 Server 端能操作資料。
