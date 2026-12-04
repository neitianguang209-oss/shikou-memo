-- 2026-12-04 じぶんタブ「わたしの現在地」(migration jibun_profile_genzaichi で適用済み)
-- テーマごとに1行。AIへの指示文は作るたびにここから組み立てる。表は anon から閉じ、jibun_api の
-- load(profile を返す)と save_profile({theme, body})だけで読み書きする。
create table if not exists public.jibun_profile (
  theme text primary key check (theme in ('キャリア','恋愛・人間関係','人生観','日々の気持ち')),
  body text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.jibun_profile enable row level security;
revoke all on public.jibun_profile from anon, authenticated;
