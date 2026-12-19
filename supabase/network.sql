-- event.sql 적용 이후 실행. 기존 모임·프로필·독점 매칭 데이터와 함수는 변경하지 않는다.
begin;

-- consent_at이 NULL인 행은 이 버전 이전에 입장한 회원이다. 과거의 동의 시점을 추정하지 않는다.
create table if not exists public.event_network_members (
  code text not null,
  member_id uuid not null,
  consent_at timestamptz,
  enabled boolean not null default true,
  topic uuid not null default gen_random_uuid() unique,
  primary key(code,member_id),
  foreign key(code,member_id) references public.event_members on delete cascade
);

create table if not exists public.event_network_blocks (
  code text not null,
  blocker uuid not null,
  blocked uuid not null,
  primary key(code,blocker,blocked),
  foreign key(code,blocker) references public.event_members on delete cascade,
  foreign key(code,blocked) references public.event_members on delete cascade,
  check(blocker<>blocked)
);
create index if not exists network_blocked on public.event_network_blocks(code,blocked);

-- 한 사람이 여러 사람과 각각 대화할 수 있다. 같은 방의 같은 두 사람에게는 신호 한 건만 허용한다.
create table if not exists public.event_network_signals (
  code text not null,
  id uuid not null default gen_random_uuid(),
  sender uuid not null,
  recipient uuid not null,
  status text not null default 'pending' check(status in ('pending','accepted','declined','open','closed')),
  updated_at timestamptz not null default clock_timestamp(),
  simulated_at timestamptz,
  primary key(code,id),
  foreign key(code,sender) references public.event_members on delete cascade,
  foreign key(code,recipient) references public.event_members on delete cascade,
  check(sender<>recipient),
  check(status<>'open' or simulated_at is not null)
);
create unique index if not exists network_one_pair
  on public.event_network_signals(code,least(sender,recipient),greatest(sender,recipient));
create index if not exists network_sent on public.event_network_signals(code,sender);
create index if not exists network_received on public.event_network_signals(code,recipient);

create table if not exists public.event_network_messages (
  id bigint generated always as identity primary key,
  code text not null,
  signal_id uuid not null,
  sender uuid not null,
  client_id uuid not null,
  body text not null check(char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  unique(code,signal_id,sender,client_id),
  foreign key(code,signal_id) references public.event_network_signals on delete cascade,
  foreign key(code,sender) references public.event_members on delete cascade
);
create index if not exists network_recent on public.event_network_messages(code,signal_id,id desc);

alter table public.event_network_members enable row level security;
alter table public.event_network_blocks enable row level security;
alter table public.event_network_signals enable row level security;
alter table public.event_network_messages enable row level security;
revoke all on public.event_network_members,public.event_network_blocks,
  public.event_network_signals,public.event_network_messages from public,anon,authenticated,service_role;
revoke all on sequence public.event_network_messages_id_seq from public,anon,authenticated,service_role;

-- 아래 내부 조회 함수는 인증된 래퍼에서만 호출한다. 상대방의 채널과 차단자 명단은 반환하지 않는다.
create or replace function public.event_network_snapshot(p_code text,p_actor uuid) returns jsonb
language sql stable set search_path='' as $$
  with hidden as (
    select blocker,blocked from public.event_network_blocks
    where code=p_code and p_actor in(blocker,blocked)
  ), mine as (
    select s.id,s.status,s.updated_at,s.recipient=p_actor as incoming,
      case when s.sender=p_actor then s.recipient else s.sender end as peer
    from public.event_network_signals s
    where s.code=p_code and p_actor in(s.sender,s.recipient)
  )
  select jsonb_build_object(
    'topic','net:'||settings.topic::text,
    'enabled',settings.enabled,
    'blocked',coalesce((
      select jsonb_agg(jsonb_build_object('id',u.id,'nickname',u.nickname) order by u.nickname,u.id)
      from hidden h join public.event_members u on u.code=p_code and u.id=h.blocked
      where h.blocker=p_actor
    ),'[]'::jsonb),
    'signals',coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id',s.id,'peer',s.peer,'incoming',s.incoming,'status',s.status,
        'at',s.updated_at,'last',case when s.status='open' then (
          select body from public.event_network_messages m
          where m.code=p_code and m.signal_id=s.id order by id desc limit 1
        ) end
      )) order by s.updated_at desc,s.id)
      from mine s where not exists(select 1 from hidden h where s.peer in(h.blocker,h.blocked))
    ),'[]'::jsonb)
  )
  from public.event_network_members settings where settings.code=p_code and settings.member_id=p_actor;
$$;

create or replace function public.event_network_rooms(p_sessions jsonb) returns jsonb
language sql stable security definer set search_path='' as $$
  select public.event_room_list(p_sessions||'{"recommendationsOnly":true}'::jsonb);
$$;

-- 모든 쓰기는 같은 방의 당사자 행만 ID 순으로 잠근다. 방 종료는 기존 event_action의 배타 잠금과 직렬화된다.
create or replace function public.event_network_action(
  p_code text,p_action text,p_host text,p_session text,p_data jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid;
  peer uuid;
  thread_id uuid := (p_data->>'signalId')::uuid;
  room_phase text;
  sig public.event_network_signals%rowtype;
  payload jsonb;
  notifications jsonb := '[]'::jsonb;
  registered boolean;
  updated boolean := false;
  private_read boolean := p_action in ('state','network','thread');
  client_key uuid;
  previous_body text;
begin
  p_data:=coalesce(p_data,'{}'::jsonb)||'{"recommendationsOnly":true}'::jsonb;
  if p_action in ('host','end','backup','restore') then
    return public.event_action(p_code,p_action,p_host,null,p_data);
  end if;
  if p_action not in ('joinProfile','state','network','thread','wave','answer','demoPass','mute','block','closeThread','say')
    then raise exception 'recommendations_only'; end if;

  if p_action='joinProfile' then
    if (p_data->'consent') is distinct from 'true'::jsonb then raise exception 'consent_required'; end if;
    select phase into room_phase from public.event_rooms where code=p_code for update;
    select exists(select 1 from public.event_members
      where code=p_code and profile_id=(p_data->>'profileId')::uuid) into registered;
    payload:=public.event_action(p_code,'joinProfile',null,p_session,p_data);
    actor:=(payload#>>'{member,me,id}')::uuid;
    if actor is null then raise exception 'join_first'; end if;
    insert into public.event_network_members as settings(code,member_id,consent_at)
      values(p_code,actor,clock_timestamp()) on conflict(code,member_id)
      do update set consent_at=excluded.consent_at where settings.consent_at is null;
    if not registered then notifications:=jsonb_build_array(payload->>'topic'); end if;
  else
    select phase into room_phase from public.event_rooms where code=p_code for share;
    if not found then raise exception 'no_room'; end if;
    if p_action='state' then
      payload:=public.event_action(p_code,'state',null,p_session,p_data);
      if not (payload ? 'member') then return payload; end if;
    end if;
    if room_phase='ended' then raise exception 'ended'; end if;
    select id into actor from public.event_members where code=p_code and session_hash=p_session;
    if actor is null then raise exception 'join_first'; end if;

    if p_action in ('wave','block') then
      peer:=(p_data->>'target')::uuid;
      if peer is null or peer=actor or not exists(
        select 1 from public.event_members where code=p_code and id=peer
      ) then raise exception 'no_target'; end if;
    elsif p_action in ('thread','say','answer','demoPass','closeThread') then
      select case when sender=actor then recipient else sender end into peer
        from public.event_network_signals where code=p_code and id=thread_id and actor in(sender,recipient);
      if peer is null then raise exception 'no_chat'; end if;
    end if;

    if private_read then
      perform id from public.event_members where code=p_code and id=actor for share;
    else
      perform id from public.event_members where code=p_code and id in(actor,peer) order by id for update;
    end if;
    if peer is not null and p_action<>'block' and exists(
      select 1 from public.event_network_blocks where code=p_code
        and ((blocker=actor and blocked=peer) or (blocker=peer and blocked=actor))
    ) then raise exception 'no_chat'; end if;
    if thread_id is not null then
      select * into sig from public.event_network_signals
        where code=p_code and id=thread_id and actor in(sender,recipient);
      if not found then raise exception 'no_chat'; end if;
    end if;

    -- 이전 참가자는 기존 방 쿠키 검증 후 최초 이용 때만 설정을 생성한다.
    insert into public.event_network_members(code,member_id)
      select p_code,u.id from public.event_members u
      where u.code=p_code and u.id in(actor,peer)
        and not exists(select 1 from public.event_network_members s where s.code=p_code and s.member_id=u.id)
      order by u.id on conflict do nothing;
  end if;

  if p_action='wave' then
    if not exists(select 1 from public.event_network_members where code=p_code and member_id=peer and enabled)
      then raise exception 'signals_off'; end if;
    insert into public.event_network_signals(code,sender,recipient)
      values(p_code,actor,peer) on conflict do nothing;
    if not found then raise exception 'signal_exists'; end if;
    updated:=true;
  elsif p_action='answer' then
    if actor<>sig.recipient then raise exception 'wrong_party'; end if;
    if sig.status<>'pending' then raise exception 'signal_handled'; end if;
    update public.event_network_signals set updated_at=clock_timestamp(),
      status=case when (p_data->>'accept')::boolean then 'accepted' else 'declined' end
      where code=p_code and id=thread_id;
    updated:=true;
  elsif p_action='demoPass' then
    if actor<>sig.sender then raise exception 'wrong_party'; end if;
    if (p_data->'simulated') is distinct from 'true'::jsonb then raise exception 'simulation_only'; end if;
    if sig.status='accepted' then
      update public.event_network_signals set status='open',simulated_at=clock_timestamp(),
        updated_at=clock_timestamp() where code=p_code and id=thread_id;
      updated:=true;
    elsif sig.status<>'open' then raise exception 'signal_handled'; end if;
  elsif p_action='mute' then
    update public.event_network_members set enabled=(p_data->>'enabled')::boolean
      where code=p_code and member_id=actor and enabled<>(p_data->>'enabled')::boolean;
    updated:=found;
  elsif p_action='block' then
    if (p_data->>'blocked')::boolean then
      insert into public.event_network_blocks(code,blocker,blocked) values(p_code,actor,peer)
        on conflict do nothing;
      updated:=found;
      update public.event_network_signals set status='closed',updated_at=clock_timestamp()
        where code=p_code and status<>'closed' and ((sender=actor and recipient=peer) or (sender=peer and recipient=actor));
    else
      delete from public.event_network_blocks where code=p_code and blocker=actor and blocked=peer;
      updated:=found;
    end if;
  elsif p_action='closeThread' then
    if sig.status='open' then
      update public.event_network_signals set status='closed',updated_at=clock_timestamp()
        where code=p_code and id=thread_id;
      updated:=true;
    elsif sig.status<>'closed' then raise exception 'no_chat'; end if;
  elsif p_action in ('say','thread') then
    if sig.status<>'open' then raise exception 'no_chat'; end if;
    if p_action='say' then
      client_key:=(p_data->>'clientId')::uuid;
      select body into previous_body from public.event_network_messages
        where code=p_code and signal_id=thread_id and sender=actor and client_id=client_key;
      if found then
        if previous_body is distinct from p_data->>'body' then raise exception 'key_reused'; end if;
      else
        if (select count(*) from public.event_network_messages where code=p_code and signal_id=thread_id
          and sender=actor and created_at>now()-interval '10 seconds')>=15
          then raise exception 'too_fast'; end if;
        insert into public.event_network_messages(code,signal_id,sender,client_id,body)
          values(p_code,thread_id,actor,client_key,p_data->>'body');
        update public.event_network_signals set updated_at=clock_timestamp() where code=p_code and id=thread_id;
        updated:=true;
      end if;
    end if;
  end if;

  -- _notify는 Next.js 서버에서만 소비한다. 브라우저에는 자기 설정의 채널만 전달한다.
  if updated then
    select coalesce(jsonb_agg('net:'||s.topic::text),'[]'::jsonb) into notifications
      from public.event_network_members s where s.code=p_code and s.member_id in(actor,peer);
  end if;
  if p_action in ('say','thread') then
    return jsonb_build_object('_notify',notifications,'messages',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'id',m.id::text,'mine',m.sender=actor,'body',m.body,'created_at',m.created_at
      ) order by m.id),'[]'::jsonb)
      from (select id,sender,body,created_at from public.event_network_messages
        where code=p_code and signal_id=thread_id order by id desc limit 100) m
    ));
  end if;
  if p_action='network' then
    return public.event_network_snapshot(p_code,actor);
  end if;

  if payload is null then
    payload:=public.event_action(p_code,'state',null,p_session,'{"recommendationsOnly":true}'::jsonb);
  end if;
  if not (payload ? 'member') then raise exception 'join_first'; end if;
  payload:=jsonb_set(payload,'{member,people}',(
    select coalesce(jsonb_agg(p.card order by p.ord),'[]'::jsonb)
    from jsonb_array_elements(payload#>'{member,people}') with ordinality p(card,ord)
    where not exists(
      select 1 from public.event_network_blocks b where b.code=p_code and
        ((b.blocker=actor and b.blocked=(p.card->>'id')::uuid) or
         (b.blocked=actor and b.blocker=(p.card->>'id')::uuid))
    )
  ));
  return jsonb_set(payload,'{member,network}',public.event_network_snapshot(p_code,actor))
         || jsonb_build_object('_notify',notifications);
end $$;

revoke execute on function public.event_network_snapshot(text,uuid),
  public.event_network_rooms(jsonb),public.event_network_action(text,text,text,text,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.event_network_rooms(jsonb),
  public.event_network_action(text,text,text,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
