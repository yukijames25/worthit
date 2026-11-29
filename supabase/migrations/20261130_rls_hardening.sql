-- =============================================================
-- worthit — RLS / データ保全の強化（2026-11-30）
-- =============================================================
-- 監査結果: docs/SECURITY_RLS_AUDIT.md
--
-- ⚠️ 本番への適用はオーナーの判断で行う（このファイルはまだどこにも適用していない）。
--    1. まずバックアップ（docs/OPERATIONS.md「Supabase バックアップ」）
--    2. ステージング（または本番のブランチ DB）で実行し、アプリで 追加・編集・👍👎・削除・
--       世帯の共有・レシート表示 を確認
--    3. 本番の SQL Editor で実行
-- すべての文は冪等（何度実行しても同じ結果）。schema.sql の後に実行する。
-- =============================================================

begin;

-- -------------------------------------------------------------
-- A1. 世帯メンバーによる他人の記録の書き換えを「満足度だけ」に制限する
-- -------------------------------------------------------------
-- 現状の "transactions: update own or household" は WITH CHECK が無く、
-- 世帯メンバーなら他人の記録の金額・メモ・日付を書き換えたり、user_id を
-- 自分に書き換えて記録を乗っ取ったりできる。RLS は列単位で制限できないので
-- トリガーで守る。
create or replace function public.transactions_guard_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- SQL Editor / service_role（auth.uid() が無い）からの更新は制限しない
  if auth.uid() is null then
    return new;
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception 'user_id cannot be changed' using errcode = '42501';
  end if;

  if auth.uid() is distinct from old.user_id then
    -- 作者以外（同じ世帯のメンバー）は満足度だけ変えられる
    if (new.type, new.amount, new.category, new.memo, new.date,
        new.image_path, new.household_id, new.created_at)
       is distinct from
       (old.type, old.amount, old.category, old.memo, old.date,
        old.image_path, old.household_id, old.created_at) then
      raise exception 'only satisfaction can be changed on shared records'
        using errcode = '42501';
    end if;
  elsif new.household_id is distinct from old.household_id
        and new.household_id is not null
        and not public.is_household_member(new.household_id) then
    -- 作者でも、自分が入っていない世帯には移せない
    raise exception 'not a member of the target household' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists transactions_guard_update on public.transactions;
create trigger transactions_guard_update
  before update on public.transactions
  for each row execute function public.transactions_guard_update();

-- 更新後の行にも同じ条件を明示する（暗黙の WITH CHECK に頼らない）
drop policy if exists "transactions: update own or household" on public.transactions;
create policy "transactions: update own or household"
  on public.transactions for update
  using (
    auth.uid() = user_id
    OR (household_id IS NOT NULL AND public.is_household_member(household_id))
  )
  with check (
    auth.uid() = user_id
    OR (household_id IS NOT NULL AND public.is_household_member(household_id))
  );

-- -------------------------------------------------------------
-- A2. 世帯を削除しても、メンバーの記録は消さない
-- -------------------------------------------------------------
-- 現状は transactions.household_id が ON DELETE CASCADE のため、オーナーが世帯を
-- 削除する（またはオーナーがアカウントを削除する）と、他のメンバーが世帯に
-- 付けた記録まで消える。SET NULL にして、各自の個人の記録として残す。
-- 制約名は Postgres の既定（<table>_<column>_fkey）。違う名前なら下で探して消す。
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_attribute att
      on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
    where con.conrelid = 'public.transactions'::regclass
      and con.contype = 'f'
      and att.attname = 'household_id'
  loop
    execute format('alter table public.transactions drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.transactions
  add constraint transactions_household_id_fkey
  foreign key (household_id) references public.households(id) on delete set null;

-- -------------------------------------------------------------
-- A3. レシート画像: 世帯メンバーに見せるのは「世帯に付けた記録の画像」だけ
-- -------------------------------------------------------------
-- 現状の "receipts: read own or household" は、同じ世帯のメンバーのフォルダ全体を
-- 読めるため、相手の個人の記録（世帯に共有していない）のレシートまで見える。
create index if not exists transactions_image_path_idx
  on public.transactions (image_path)
  where image_path is not null;

drop policy if exists "receipts: read own or household" on storage.objects;
create policy "receipts: read own or household"
  on storage.objects for select
  using (
    bucket_id = 'receipts'
    AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR exists (
        select 1 from public.transactions t
        where t.image_path = storage.objects.name
          and t.household_id is not null
          and public.is_household_member(t.household_id)
      )
    )
  );

-- -------------------------------------------------------------
-- A4. 異常に長い文字列を入れさせない
-- -------------------------------------------------------------
-- 画面の上限はメモ 40 文字・カテゴリ 20 文字。CSV 取り込みの摘要を考えて余裕を持たせる。
-- NOT VALID なので既存の行は検査しない（新しい書き込みだけ）。
alter table public.transactions drop constraint if exists transactions_memo_len;
alter table public.transactions
  add constraint transactions_memo_len check (char_length(memo) <= 500) not valid;
alter table public.transactions drop constraint if exists transactions_category_len;
alter table public.transactions
  add constraint transactions_category_len check (char_length(category) <= 100) not valid;

commit;
