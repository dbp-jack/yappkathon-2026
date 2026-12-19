-- schema.sql, chat.sql 이후 적용한다. 행사 쿠키와 메시지는 방별로 분리한다.
begin;

create table if not exists public.event_rooms (
  code text primary key check (code ~ '^[A-Z0-9]{8}$'),
  host_hash text not null,
  topic uuid not null default gen_random_uuid(),
  phase text not null default 'lobby' check (phase in ('lobby','matching','game','result','ended')),
  round_no smallint not null default 0 check (round_no between 0 and 5),
  created_at timestamptz not null default now()
);
-- 기존 방은 단계·투표·짝을 보존한다. 처음 이관할 때만 진행 중인 단계에 시간을 준다.
alter table public.event_rooms
  add column if not exists backup_hash text,
  add column if not exists deadline timestamptz,
  add column if not exists fallback_at timestamptz;
update public.event_rooms set fallback_at=clock_timestamp()+interval '30 seconds'
  where phase='matching' and fallback_at is null;
update public.event_rooms set deadline=clock_timestamp()+interval '20 seconds'
  where phase='game' and deadline is null;
create table if not exists public.event_members (
  code text not null references public.event_rooms on delete cascade,
  id uuid not null default gen_random_uuid(),
  session_hash text not null,
  nickname varchar(10) not null,
  animal smallint not null check (animal between 0 and 11),
  element smallint not null check (element between 0 and 4),
  yin boolean not null,
  tarot smallint not null check (tarot between 0 and 6),
  joined_at timestamptz not null default now(),
  primary key(code,id), unique(code,session_hash)
);
create unique index if not exists event_names on public.event_members(code,lower(nickname));

create table if not exists public.event_invites (
  code text not null, sender uuid not null, recipient uuid not null,
  primary key(code,sender,recipient),
  foreign key(code,sender) references public.event_members on delete cascade,
  foreign key(code,recipient) references public.event_members on delete cascade,
  check (sender<>recipient)
);
create unique index if not exists event_invite_pair
  on public.event_invites(code,least(sender,recipient),greatest(sender,recipient));

create table if not exists public.event_matches (
  code text not null, id uuid not null default gen_random_uuid(),
  a uuid not null, b uuid not null, closed_at timestamptz,
  primary key(code,id),
  foreign key(code,a) references public.event_members on delete cascade,
  foreign key(code,b) references public.event_members on delete cascade,
  check (a<>b)
);
create table if not exists public.event_votes (
  code text not null, member_id uuid not null,
  round_no smallint not null check (round_no between 1 and 5),
  choice smallint not null check (choice in (0,1)),
  primary key(code,round_no,member_id),
  foreign key(code,member_id) references public.event_members on delete cascade
);
create table if not exists public.event_messages (
  code text not null, match_id uuid not null,
  id bigint generated always as identity primary key,
  sender uuid not null, body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  foreign key(code,match_id) references public.event_matches on delete cascade,
  foreign key(code,sender) references public.event_members on delete cascade
);
create index if not exists event_recent on public.event_messages(code,match_id,id desc);

alter table public.event_rooms enable row level security;
alter table public.event_members enable row level security;
alter table public.event_invites enable row level security;
alter table public.event_matches enable row level security;
alter table public.event_votes enable row level security;
alter table public.event_messages enable row level security;
revoke all on public.event_rooms, public.event_members, public.event_invites, public.event_matches,
  public.event_votes, public.event_messages from public,anon,authenticated;
grant all on public.event_rooms, public.event_members, public.event_invites, public.event_matches,
  public.event_votes, public.event_messages to service_role;
grant usage on sequence public.event_messages_id_seq to service_role;

-- 세션 식별자, 권한 정보는 화면용 카드에 포함하지 않는다.
create or replace view public.event_cards with (security_invoker=true) as
  select code,id,joined_at,jsonb_build_object('id',id,'nickname',nickname,'animal',animal,
    'element',element,'yin',yin,'tarot',tarot) as card from public.event_members;
revoke all on public.event_cards from public,anon,authenticated;
grant select on public.event_cards to service_role;

-- 생년월일 없이 만 14세 조건 충족과 이용자 동의를 구분한다. 본인에게만 노출한다.
alter table public.profiles add column if not exists age_qualified boolean;

-- 기존 쿠키로 참가했던 회원은 profile_id가 없다. 닉네임 등으로 추정해서 연결하지 않는다.
alter table public.event_members add column if not exists profile_id uuid
  references public.profiles(id) on delete set null;
create unique index if not exists event_profile_once on public.event_members(code,profile_id)
  where profile_id is not null;
create index if not exists event_profile_lookup on public.event_members(profile_id) where profile_id is not null;

-- 일반 신호와 모든 행사에서 같은 profile_id 기본키를 사용해 한 사람당 한 자리만 허용한다.
alter table public.chat_members
  alter column signal_id drop not null,
  add column if not exists event_code text,
  add column if not exists event_match_id uuid;
do $$
begin
  if not exists(select 1 from pg_constraint where conrelid='public.chat_members'::regclass and conname='chat_origin') then
    alter table public.chat_members add constraint chat_origin check (
      (signal_id is not null and event_code is null and event_match_id is null) or
      (signal_id is null and event_code is not null and event_match_id is not null)
    );
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.chat_members'::regclass and conname='chat_event_fk') then
    alter table public.chat_members add constraint chat_event_fk foreign key(event_code,event_match_id)
      references public.event_matches(code,id) on delete cascade;
  end if;
end $$;
create index if not exists chat_event_lookup on public.chat_members(event_code,event_match_id)
  where event_code is not null;

-- 새 매칭 양쪽의 다른 초대는 한 번에 정리한다. 종료된 행사의 이력은 건드리지 않는다.
-- 요청이 발생한 방은 API에서 갱신하므로 다른 참여 방과 개인 신호함에만 빈 알림을 보낸다.
create or replace function public.event_slots_changed() returns trigger
language plpgsql security definer set search_path='' as $$
declare dest record;
begin
  if tg_op='INSERT' then
    with pending as materialized (
      select i.code,i.sender,i.recipient from public.event_invites i
      join public.event_rooms r on r.code=i.code and r.phase<>'ended'
      where exists(
        select 1 from slots s join public.event_members u on u.profile_id=s.profile_id
        where u.code=i.code and u.id in(i.sender,i.recipient)
      ) order by i.code,i.sender,i.recipient for update of i
    )
    delete from public.event_invites i using pending p
      where (i.code,i.sender,i.recipient)=(p.code,p.sender,p.recipient);
  end if;
  for dest in
    select distinct 'event:'||r.topic::text as topic from slots s
      join public.event_members u on u.profile_id=s.profile_id
      join public.event_rooms r on r.code=u.code and r.phase<>'ended'
      where r.code is distinct from s.event_code
    union
    select 'santa:'||p.inbox_key::text from slots s join public.profiles p on p.id=s.profile_id
      where s.event_code is not null
  loop
    perform realtime.send('{}'::jsonb,'refresh',dest.topic,false);
  end loop;
  return null;
end $$;
drop trigger if exists event_slots_added on public.chat_members;
create trigger event_slots_added after insert on public.chat_members
  referencing new table as slots for each statement execute function public.event_slots_changed();
drop trigger if exists event_slots_removed on public.chat_members;
create trigger event_slots_removed after delete on public.chat_members
  referencing old table as slots for each statement execute function public.event_slots_changed();

-- 구버전의 직접 삭제로 활성 매칭을 우회하거나 연결된 참가자를 구회원으로 바꿀 수 없다.
create or replace function public.event_guard_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.chat_members where profile_id=old.id)
    or exists(select 1 from public.event_members u join public.event_rooms r on u.code=r.code
        where u.profile_id=old.id and r.phase<>'ended')
    then raise exception 'active_match'; end if;
  return old;
end $$;
drop trigger if exists event_guard_profile on public.profiles;
create trigger event_guard_profile before delete on public.profiles
  for each row execute function public.event_guard_profile();

-- 운세 재발급은 기존 세션 잠금부터 새 세션 발급까지 한 트랜잭션이다.
-- 활성 매칭이 없는 참가자는 행사 당시 카드와 투표를 그대로 유지하면서 다시 뽑을 수 있다.
create or replace function public.santa_issue_profile(
  p_previous text,p_next text,p_create_only boolean,p_card jsonb
) returns uuid language plpgsql security definer set search_path='' as $$
declare previous_id uuid;
  next_id uuid;
begin
  if p_previous is not null then
    select id into previous_id from public.profiles where session_hash=p_previous and not is_seed for update;
    if previous_id is not null and p_create_only then raise exception 'profile_changed'; end if;
    if exists(select 1 from public.chat_members where profile_id=previous_id)
      then raise exception 'active_match'; end if;
  end if;
  insert into public.profiles(session_hash,nickname,animal,element,yin,tarot,eligible,age_qualified)
    values(p_next,p_card->>'nickname',(p_card->>'animal')::smallint,(p_card->>'element')::smallint,
      (p_card->>'yin')::boolean,(p_card->>'tarot')::smallint,(p_card->>'eligible')::boolean,(p_card->>'age_qualified')::boolean)
    returning id into next_id;
  if previous_id is not null then
    update public.event_members u set profile_id=next_id from public.event_rooms r
      where u.profile_id=previous_id and u.code=r.code and r.phase<>'ended';
    delete from public.profiles where id=previous_id;
  end if;
  return next_id;
end $$;

-- 기존 호출과 같은 시그니처를 유지한다. 추천 모드는 모임 코드와 상태만 읽는다.
create or replace function public.event_room_list(p_sessions jsonb) returns jsonb
language sql stable security definer set search_path='' as $$
  select case when p_sessions @> '{"recommendationsOnly":true}' then (
    select coalesce(jsonb_agg(jsonb_build_object('code',u.code,'phase',r.phase)
      order by u.joined_at desc,u.code),'[]'::jsonb)
    from jsonb_each_text(p_sessions - 'recommendationsOnly') ticket
    join public.event_members u on u.code=ticket.key and u.session_hash=ticket.value
    join public.event_rooms r on r.code=u.code and r.phase<>'ended'
  ) else (
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'code',u.code,'phase',r.phase,
    'match',case when m.id is not null then jsonb_build_object(
      'id',m.id,'nickname',peer.nickname,'animal',peer.animal
    ) end
  )) order by u.joined_at desc,u.code),'[]'::jsonb)
  from jsonb_each_text(p_sessions) ticket
  join public.event_members u on u.code=ticket.key and u.session_hash=ticket.value
  join public.event_rooms r on r.code=u.code and r.phase<>'ended'
  left join public.event_matches m on m.code=u.code and m.closed_at is null and u.id in(m.a,m.b)
  left join public.event_members peer on peer.code=u.code and peer.id=case when u.id=m.a then m.b else m.a end
  ) end;
$$;
revoke execute on function public.event_slots_changed(),public.event_guard_profile(),public.event_room_list(jsonb),
  public.santa_issue_profile(text,text,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.event_room_list(jsonb),
  public.santa_issue_profile(text,text,boolean,jsonb) to service_role;


-- 주최자 전환, 매칭, 단계 변경은 배타 잠금으로 처리한다.
-- 같은 라운드의 투표끼리는 동시에 처리하고 중복은 기본키로 차단한다.
create or replace function public.event_action(
  p_code text, p_action text, p_host text, p_session text, p_data jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.event_rooms%rowtype;
  link public.event_matches%rowtype;
  is_host boolean := p_action in ('host','matching','game','reveal','next','end','backup','restore');
  recommendations_only boolean := p_data @> '{"recommendationsOnly":true}';
  writing boolean := p_action not in ('host','state','summary','chat');
  -- 기존 앱은 투표 결과로도 전체 상태를 기대하므로 명시한 요청에만 요약 응답을 준다.
  partial_state boolean := p_action='summary' or (p_action='vote' and p_data @> '{"summary":true}');
  actor uuid;
  actor_profile uuid;
  target_profile uuid;
  own_profile public.profiles%rowtype;
  occupied boolean := false;
  peer uuid;
  target_id uuid := (p_data->>'target')::uuid;
  match_id_arg uuid := (p_data->>'matchId')::uuid;
  n integer;
  paired integer;
  vote_a integer;
  vote_b integer;
  payload jsonb;
  participant jsonb;
begin
  if recommendations_only and p_action not in ('state','host','joinProfile','end','backup','restore')
    then raise exception 'recommendations_only'; end if;
  if writing and p_action<>'vote' then
    select * into r from public.event_rooms where code=p_code for update;
  else
    select * into r from public.event_rooms where code=p_code for share;
  end if;
  if r.code is null then raise exception 'no_room'; end if;
  if is_host and p_action<>'restore' and p_host is distinct from r.host_hash
    then raise exception 'host_only'; end if;
  if writing and r.phase='ended' then raise exception 'ended'; end if;

  -- 토큰 원문은 API 경계 밖으로 보내지 않는다. 복구와 동시에 이전 권한과 백업을 폐기한다.
  if p_action='backup' then
    if coalesce(p_data->>'backup_hash','') !~ '^[0-9a-f]{64}$' then raise exception 'invalid_backup'; end if;
    update public.event_rooms set backup_hash=p_data->>'backup_hash' where code=p_code;
    return jsonb_build_object('code',p_code);
  elsif p_action='restore' then
    if r.backup_hash is null or (p_data->>'backup_hash') is distinct from r.backup_hash
      or coalesce(p_data->>'host_hash','') !~ '^[0-9a-f]{64}$' then raise exception 'invalid_backup'; end if;
    update public.event_rooms set host_hash=p_data->>'host_hash',backup_hash=null where code=p_code;
    return jsonb_build_object('code',p_code,'topic','event:'||r.topic::text);
  end if;

  if is_host and writing then
    if p_action in ('game','reveal','next') and p_data ? 'round' and (p_data->>'round')::int is distinct from r.round_no
      then raise exception 'stale_round'; end if;
    if p_action='matching' and r.phase='lobby' then
      if (select count(*) from public.event_members where code=p_code)<2
        then raise exception 'need_people'; end if;
      r.phase:='matching';
    elsif p_action='game' and r.phase='matching' then
      if not exists(select 1 from public.event_matches where code=p_code and closed_at is null)
        and (r.fallback_at is null or clock_timestamp()<r.fallback_at
          or (p_data->'unpaired') is distinct from 'true'::jsonb or (p_data->>'round')::int is distinct from 0)
        then raise exception 'need_pair'; end if;
      r.phase:='game'; r.round_no:=1;
    elsif p_action='reveal' and r.phase='game' then
      if (p_data->'early') is distinct from 'true'::jsonb and clock_timestamp()<r.deadline
        and (select count(*) from public.event_votes where code=p_code and round_no=r.round_no)
          < (select count(*) from public.event_members where code=p_code)
        then raise exception 'wait_for_votes'; end if;
      r.phase:='result';
    elsif p_action='next' and r.phase='result' and r.round_no<5 then
      r.phase:='game'; r.round_no:=r.round_no+1;
    elsif p_action='end' then
      r.phase:='ended';
      delete from public.chat_members where event_code=p_code;
    else raise exception 'wrong_phase'; end if;
    r.fallback_at:=case when r.phase='matching' then clock_timestamp()+interval '30 seconds' end;
    r.deadline:=case when r.phase='game' then clock_timestamp()+interval '20 seconds' end;
    update public.event_rooms set phase=r.phase,round_no=r.round_no,
      deadline=r.deadline,fallback_at=r.fallback_at,
      backup_hash=case when r.phase='ended' then null else r.backup_hash end
      where code=p_code;
  elsif not is_host then
    select id,profile_id into actor,actor_profile from public.event_members
      where code=p_code and session_hash=p_session;
    if p_action='joinProfile' then
      if p_session is null then raise exception 'profile_needed'; end if;
      -- 실제 소유권은 서버가 전달한 개인 세션 해시로만 확인한다.
      select * into own_profile from public.profiles
        where session_hash=p_data->>'profileHash' and not is_seed for update;
      if not found then raise exception 'profile_needed'; end if;
      if own_profile.id is distinct from (p_data->>'profileId')::uuid
        or (actor is not null and actor_profile is distinct from own_profile.id)
        then raise exception 'profile_changed'; end if;
      if not own_profile.eligible then raise exception 'age_required'; end if;
      actor_profile:=own_profile.id;
      if actor is null then
        -- 방 쿠키가 만료된 경우 같은 본인 프로필로만 다시 입장한다.
        update public.event_members set session_hash=p_session
          where code=p_code and profile_id=actor_profile returning id into actor;
      end if;
      if actor is null then
        if exists(select 1 from public.event_members where code=p_code and lower(nickname)=lower(p_data->>'nickname'))
          then raise exception 'name_taken'; end if;
        insert into public.event_members(code,session_hash,profile_id,nickname,animal,element,yin,tarot)
          values(p_code,p_session,actor_profile,p_data->>'nickname',own_profile.animal,
            own_profile.element,own_profile.yin,own_profile.tarot)
          returning id into actor;
      end if;
    elsif p_action not in ('state','summary') and actor is null then raise exception 'join_first'; end if;

    if p_action in ('invite','accept','decline','cancel') then
      if r.phase='lobby' then raise exception 'wrong_phase'; end if;
      select profile_id into target_profile from public.event_members where code=p_code and id=target_id;
      if not found or target_id=actor then raise exception 'no_target'; end if;
      -- 일반 send_signal, respond_signal과 동일한 잠금 순서로 양방향 경쟁을 직렬화한다.
      perform id from public.profiles where id in(actor_profile,target_profile) order by id for update;
      if exists(select 1 from public.event_members where code=p_code and
        ((id=actor and profile_id is distinct from actor_profile) or
         (id=target_id and profile_id is distinct from target_profile)))
        then raise exception 'profile_changed'; end if;
      if exists(select 1 from public.chat_members where profile_id in(actor_profile,target_profile))
        then raise exception 'taken'; end if;
      if exists(select 1 from public.event_matches where code=p_code and closed_at is null
        and (a in(actor,target_id) or b in(actor,target_id))) then raise exception 'taken'; end if;
      if p_action='invite' then
        -- 수락 전 신호의 존재 여부는 해당 방 밖으로 알리지 않는다.
        insert into public.event_invites(code,sender,recipient) values(p_code,actor,target_id)
          on conflict do nothing;
        if not found then raise exception 'duplicate_invite'; end if;
      elsif p_action='cancel' then
        delete from public.event_invites where code=p_code and sender=actor and recipient=target_id;
        if not found then raise exception 'no_invite'; end if;
      else
        delete from public.event_invites where code=p_code and sender=target_id and recipient=actor;
        if not found then raise exception 'no_invite'; end if;
        if p_action='accept' then
          insert into public.event_matches(code,a,b) values(p_code,target_id,actor) returning * into link;
          -- 일반 신호와 같은 순서로 대기 행을 선점한 뒤 나머지 신호와 행사 초대를 정리한다.
          perform id from public.signals where status='PENDING'
            and (from_id in(actor_profile,target_profile) or to_id in(actor_profile,target_profile))
            order by id for update;
          update public.signals set status='DECLINED',responded_at=now() where status='PENDING'
            and (from_id in(actor_profile,target_profile) or to_id in(actor_profile,target_profile));
          insert into public.chat_members(profile_id,event_code,event_match_id)
            select p.id,p_code,link.id from public.profiles p where p.id in(actor_profile,target_profile) order by p.id;
          delete from public.event_invites where code=p_code
            and (sender in(actor,target_id) or recipient in(actor,target_id));
        end if;
      end if;
    elsif p_action='vote' then
      if r.phase<>'game' or (p_data->>'round')::int is distinct from r.round_no
        then raise exception 'stale_round'; end if;
      if r.deadline is null or clock_timestamp()>=r.deadline then raise exception 'time_up'; end if;
      insert into public.event_votes(code,member_id,round_no,choice)
        values(p_code,actor,r.round_no,(p_data->>'choice')::smallint) on conflict do nothing;
      if not found then raise exception 'already_voted'; end if;
    elsif p_action in ('leave','chat','message') then
      if r.phase='ended' or not exists(select 1 from public.event_matches
        where code=p_code and id=match_id_arg and closed_at is null and actor in(a,b))
        then raise exception 'no_chat'; end if;
      if p_action='leave' then
        update public.event_matches set closed_at=now() where code=p_code and id=match_id_arg;
        delete from public.chat_members where event_code=p_code and event_match_id=match_id_arg;
      elsif p_action='message' then
        if (select count(*) from public.event_messages where code=p_code and match_id=match_id_arg
          and sender=actor and created_at>now()-interval '10 seconds')>=15
          then raise exception 'too_fast'; end if;
        insert into public.event_messages(code,match_id,sender,body)
          values(p_code,match_id_arg,actor,p_data->>'body');
      end if;
    elsif p_action not in ('state','summary','joinProfile') then raise exception 'wrong_phase'; end if;
  end if;

  -- 같은 모임의 유효한 참여자에게만 행사 전용 카드와 익명 ID를 반환한다.
  -- 기존 진행 단계와 개인·행사 대화 여부는 추천 대상을 제한하지 않는다.
  if recommendations_only then
    payload:=jsonb_build_object(
      'code',p_code,'phase',r.phase,
      'count',(select count(*) from public.event_members where code=p_code),
      'serverNow',floor(extract(epoch from clock_timestamp())*1000)::bigint,
      'round',0,'pairs',0,'votes',0,'deadline',null,'fallbackAt',null
    );
    if not is_host and actor is null then return payload; end if;
    payload:=payload||jsonb_build_object('topic','event:'||r.topic::text);
    if is_host then return payload||jsonb_build_object('host',true); end if;
    if r.phase='ended' then return payload; end if;
    return payload||jsonb_build_object('member',jsonb_build_object(
      'me',(select card from public.event_cards where code=p_code and id=actor),
      'people',(select coalesce(jsonb_agg(card order by joined_at,id),'[]'::jsonb)
        from public.event_cards where code=p_code and id<>actor),
      'incoming','[]'::jsonb,'sent','[]'::jsonb
    ));
  end if;

  -- 실시간 갱신 신호는 커밋 성공 후 API에서 한 번만 전송한다.
  if p_action in ('chat','message') then
    return jsonb_build_object('topic','event-chat:'||match_id_arg::text,'messages',(
      select coalesce(jsonb_agg(jsonb_build_object('id',m.id::text,'mine',m.sender=actor,
        'body',m.body,'created_at',m.created_at) order by m.id),'[]'::jsonb)
      from (select id,sender,body,created_at from public.event_messages
        where code=p_code and match_id=match_id_arg order by id desc limit 100) m
    ));
  end if;

  select count(*) into n from public.event_members where code=p_code;
  select count(*) into paired from public.event_matches where code=p_code and closed_at is null;
  select count(*) filter(where choice=0),count(*) filter(where choice=1) into vote_a,vote_b
    from public.event_votes where code=p_code and round_no=r.round_no;
  payload:=jsonb_build_object('code',p_code,'phase',r.phase,'round',r.round_no,
    'count',n,'pairs',paired,'votes',vote_a+vote_b,
    'serverNow',floor(extract(epoch from clock_timestamp())*1000)::bigint,
    'deadline',floor(extract(epoch from r.deadline)*1000)::bigint,
    'fallbackAt',floor(extract(epoch from r.fallback_at)*1000)::bigint);
  if r.phase='result' then payload:=payload||jsonb_build_object('totals',jsonb_build_array(vote_a,vote_b)); end if;
  if partial_state then payload:=payload||jsonb_build_object('partial',true); end if;
  if not is_host and actor is null then return payload; end if;
  payload:=payload||jsonb_build_object('topic','event:'||r.topic::text);
  if is_host then return payload||jsonb_build_object('host',true); end if;

  participant:='{}'::jsonb;
  if r.phase in ('game','result') then
    participant:=jsonb_build_object('vote',(
      select choice from public.event_votes where code=p_code and round_no=r.round_no and member_id=actor
    ));
    if r.phase='result' then
      participant:=participant||jsonb_build_object('partnerVote',(
        select v.choice from public.event_matches m join public.event_votes v
          on v.code=m.code and v.round_no=r.round_no and v.member_id=case when m.a=actor then m.b else m.a end
        where m.code=p_code and actor in(m.a,m.b) and m.closed_at is null
      ));
    end if;
  end if;
  if partial_state then return payload||jsonb_build_object('member',jsonb_strip_nulls(participant)); end if;

  occupied:=exists(select 1 from public.chat_members where profile_id=actor_profile
    and event_code is distinct from p_code);
  participant:=participant||jsonb_build_object(
    'busyElsewhere',occupied,
    'me',(select card from public.event_cards where code=p_code and id=actor),
    'people','[]'::jsonb,'incoming','[]'::jsonb,'sent','[]'::jsonb);
  if not occupied and r.phase not in ('lobby','ended') then
    participant:=participant||jsonb_build_object(
      'incoming',(select coalesce(jsonb_agg(sender),'[]'::jsonb) from public.event_invites where code=p_code and recipient=actor),
      'sent',(select coalesce(jsonb_agg(recipient),'[]'::jsonb) from public.event_invites where code=p_code and sender=actor)
    );
    select * into link from public.event_matches where code=p_code and actor in(a,b) and closed_at is null;
    if found then
      peer:=case when actor=link.a then link.b else link.a end;
      participant:=participant||jsonb_build_object('match',jsonb_build_object(
        'id',link.id,'first',actor=link.a,'other',(select card from public.event_cards where code=p_code and id=peer)
      ));
    else
      participant:=participant||jsonb_build_object('people',(
        select coalesce(jsonb_agg(c.card order by c.joined_at,c.id),'[]'::jsonb)
        from public.event_cards c where c.code=p_code and c.id<>actor
        and not exists(select 1 from public.event_members u
          join public.chat_members slot on slot.profile_id=u.profile_id where u.code=p_code and u.id=c.id)
        and not exists(select 1 from public.event_matches m where m.code=p_code
          and m.closed_at is null and c.id in(m.a,m.b))
      ));
    end if;
  end if;
  return payload||jsonb_build_object('member',jsonb_strip_nulls(participant));
end $$;
revoke execute on function public.event_action(text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.event_action(text,text,text,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
