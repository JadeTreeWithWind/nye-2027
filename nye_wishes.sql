-- 新年願望。在 Supabase 的 SQL Editor 執行一次。
-- 全是空白的會被擋下，不然灌一堆空白就能洗掉紀錄。
-- 訪客只能讀和新增，不能改、不能刪；時間由資料庫蓋章。
create table public.nye_wishes (
  id text primary key check (id like 'w-%' and char_length(id) <= 40),
  name text not null check (char_length(name) between 1 and 16),
  text text not null check (char_length(text) between 1 and 60 and text ~ '[^\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]'),
  created_at timestamptz not null default now()
);
create index on public.nye_wishes (created_at desc);
alter table public.nye_wishes enable row level security;
revoke all on public.nye_wishes from anon, authenticated;
grant select on public.nye_wishes to anon;
grant insert (id, name, text) on public.nye_wishes to anon;
create policy "anyone can read" on public.nye_wishes for select to anon using (true);
create policy "anyone can wish" on public.nye_wishes for insert to anon with check (true);

-- 最多 5000 筆，免得被灌爆、拖垮同專案的作品集網站
-- ponytail: 每次新增都重數一遍，這個量還很快；上限要調大再改用計數表
create function public.nye_wishes_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.nye_wishes) >= 5000 then raise exception 'wish pool is full'; end if;
  return new;
end $$;
revoke execute on function public.nye_wishes_cap() from public, anon, authenticated;
create trigger nye_wishes_cap before insert on public.nye_wishes for each row execute function public.nye_wishes_cap();
