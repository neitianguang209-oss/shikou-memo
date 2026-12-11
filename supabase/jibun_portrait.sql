-- 2026-12-11 「わたしの物語」(思考メモ v3.4.0)。Supabase には migration jibun_portrait として適用済み。
-- 表は anon から閉じ、書き込みは Edge Function jibun-structure(mode='portrait')だけ、読み出しは jibun_api('load') の portraits。
create table if not exists public.jibun_portrait (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('career','whole')),   -- career=就活用 / whole=人として(恋愛・人生観も)
  body jsonb not null,          -- one_line, one_line_note, story[{label,text,refs}], strengths, cautions, axis|values, tensions, gaps, shukatsu, change
  basis_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists jibun_portrait_scope_idx on public.jibun_portrait (scope, created_at desc);
alter table public.jibun_portrait enable row level security;
revoke all on public.jibun_portrait from anon, authenticated;
-- jibun_api('load') に 'portraits'(scope ごとに新しい6版)を足した。週次バックアップ(app_backups_dump_part / backup-supabase.ps1)にも追加済み。
