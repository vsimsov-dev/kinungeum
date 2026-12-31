-- 아이성장: 가족 단위로만 읽고 쓸 수 있는 구조 (RLS)
create table public.families (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
);
create table public.members (
  user_id uuid primary key references auth.users on delete cascade,
  family_id uuid not null references public.families on delete cascade
);

create function public.my_family() returns uuid
language sql stable security definer set search_path = '' as
$$ select family_id from public.members where user_id = auth.uid() $$;

create table public.children (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null default public.my_family() references public.families on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  sex smallint not null check (sex in (1, 2)),
  birth date not null,
  gh_name text check (char_length(gh_name) <= 20),  -- 표시한 기간의 이름
  gh_start date,  -- 기간 시작일
  gh_end date,    -- 기간 종료일 (비어 있으면 진행 중)
  check (gh_end is null or (gh_start is not null and gh_end >= gh_start))
);
create table public.measurements (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children on delete cascade,
  date date not null,
  h numeric(4,1) check (h between 30 and 220),
  w numeric(4,1) check (w between 1 and 200),
  check (h is not null or w is not null)
);

alter table public.families enable row level security;
alter table public.members enable row level security;
alter table public.children enable row level security;
alter table public.measurements enable row level security;

create policy own_family on public.families for select to authenticated using (id = public.my_family());
create policy own_member on public.members for select to authenticated using (user_id = auth.uid());
create policy family_children on public.children for all to authenticated
  using (family_id = public.my_family()) with check (family_id = public.my_family());
create policy family_measurements on public.measurements for all to authenticated
  using (exists (select 1 from public.children c where c.id = child_id and c.family_id = public.my_family()))
  with check (exists (select 1 from public.children c where c.id = child_id and c.family_id = public.my_family()));

create function public.create_family() returns void
language plpgsql security definer set search_path = '' as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  insert into public.families default values returning id into fid;
  insert into public.members values (auth.uid(), fid);
end $$;

create function public.join_family(invite_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare fid uuid;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  select id into fid from public.families where code = invite_code;
  if fid is null then raise exception '초대코드가 맞지 않습니다'; end if;
  insert into public.members values (auth.uid(), fid);
end $$;

create function public.leave_family() returns void
language plpgsql security definer set search_path = '' as $$
declare fid uuid;
begin
  delete from public.members where user_id = auth.uid() returning family_id into fid;
  -- 마지막 구성원이 나가면 가족과 기록을 삭제
  delete from public.families f where f.id = fid
    and not exists (select 1 from public.members m where m.family_id = f.id);
end $$;

create function public.new_invite_code() returns void
language sql security definer set search_path = '' as
$$ update public.families set code = substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) where id = public.my_family() $$;

create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  perform public.leave_family();
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.leave_family(), public.new_invite_code(), public.delete_account() from public, anon;
grant execute on function public.leave_family(), public.new_invite_code(), public.delete_account() to authenticated;

grant select on public.families, public.members to authenticated;
grant select, insert, update, delete on public.children, public.measurements to authenticated;
revoke execute on function public.create_family(), public.join_family(text) from public, anon;
grant execute on function public.create_family(), public.join_family(text), public.my_family() to authenticated;

-- 치아 기록: 행이 있으면 난 이. gone이면 빠진 이 (날짜는 모를 수 있음)
create table public.teeth (
  child_id uuid not null references public.children on delete cascade,
  tooth smallint not null,  -- FDI 번호. 11~47 영구치, 51~85 젖니
  erupted date,
  gone boolean not null default false,
  shed date,
  primary key (child_id, tooth),
  constraint teeth_tooth_check check ((tooth / 10 between 5 and 8 and tooth % 10 between 1 and 5)
    or (tooth / 10 between 1 and 4 and tooth % 10 between 1 and 7 and not gone)),
  check (shed is null or (gone and (erupted is null or shed >= erupted)))
);
alter table public.teeth enable row level security;
create policy family_teeth on public.teeth for all to authenticated
  using (exists (select 1 from public.children c where c.id = child_id and c.family_id = public.my_family()))
  with check (exists (select 1 from public.children c where c.id = child_id and c.family_id = public.my_family()));
revoke all on public.teeth from anon;
grant select, insert, update, delete on public.teeth to authenticated;
