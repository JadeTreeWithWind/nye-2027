-- 聊天紀錄。在 Supabase 的 SQL Editor 執行一次。
-- 全是空白的會被擋下，不然灌一堆空白就能洗掉紀錄。
-- 訪客只能讀和新增，不能改、不能刪。拿到網址的人都讀得到全部聊天。
create table public.nye_chat (
  id text primary key check (id not like 'w-%' and char_length(id) between 1 and 40),
  name text not null check (char_length(name) between 1 and 16),
  text text not null check (char_length(text) between 1 and 200 and text ~ '[^\s\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]'),
  sent_at timestamptz not null default now()
);
create index on public.nye_chat (sent_at desc);
alter table public.nye_chat enable row level security;
revoke all on public.nye_chat from anon, authenticated;
grant select on public.nye_chat to anon;
grant insert (id, name, text, sent_at) on public.nye_chat to anon;
create policy "anyone can read" on public.nye_chat for select to anon using (true);
-- 元旦當天可以補存跨年夜的舊訊息，之後只能存「現在」的，免得有人塞假的舊紀錄
create policy "anyone can chat" on public.nye_chat for insert to anon with check (
  sent_at <= now() + interval '1 minute'
  and (sent_at > now() - interval '5 minutes'
    or (now() < '2027-01-02 00:00+08' and sent_at > '2026-12-31 00:00+08'))
);

-- 最多 20000 筆，免得被灌爆、拖垮同專案的作品集網站
-- ponytail: 每次新增都重數一遍，這個量還很快；上限要調大再改用計數表
create function public.nye_chat_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.nye_chat) >= 20000 then raise exception 'chat is full'; end if;
  return new;
end $$;
revoke execute on function public.nye_chat_cap() from public, anon, authenticated;
create trigger nye_chat_cap before insert on public.nye_chat for each row execute function public.nye_chat_cap();
