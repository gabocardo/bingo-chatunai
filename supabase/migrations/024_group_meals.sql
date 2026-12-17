begin;
create function public.sell_group(p_request uuid,p_event uuid,p_lines jsonb,p_method text,p_total numeric)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 req public.sale_requests; line jsonb; sold jsonb:='[]';
 args jsonb:=jsonb_build_object('group',p_lines,'event',p_event,'method',p_method,'total',p_total);
begin
 if not exists(select from team_members where user_id=auth.uid() and role in ('admin','entrada','caixa')) then raise exception 'Sem permissão';end if;
 if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 180 then raise exception 'Venda inválida';end if;
 insert into sale_requests(id,actor,payload) values(p_request,auth.uid(),args) on conflict do nothing;
 select * into strict req from sale_requests where id=p_request for update;
 if req.actor is distinct from auth.uid() or req.payload<>args then raise exception 'Venda divergente';end if;
 if req.result is not null then return req.result;end if;
 for line in select value from jsonb_array_elements(p_lines) order by value->>'id' loop
  if not exists(select from tickets where id=(line->>'id')::uuid and event_id=p_event) then raise exception 'Convite inválido';end if;
  sold:=sold||public.sell_numbered(gen_random_uuid(),(line->>'id')::uuid,line->>'type',line->>'name',p_method,line->>'phone');
 end loop;
 if p_total is distinct from (select sum((value->>'price')::numeric) from jsonb_array_elements(sold)) then raise exception 'Confira os preços';end if;
 update sale_requests set result=sold where id=p_request;
 return sold;
end $$;

create table public.meal_people(
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events,
 name text not null check(length(trim(name)) between 2 and 100), actor uuid not null default auth.uid()
);
create unique index meal_name on public.meal_people(event_id,lower(trim(name)));
create table public.meal_orders(
 id uuid primary key default gen_random_uuid(),volunteer uuid not null references public.meal_people,
 product_id uuid not null references public.products,name text not null,actor uuid not null default auth.uid(),
 operator_name text not null,created_at timestamptz not null default now(),status_changed_at timestamptz not null default now(),
 status text not null default 'recebido',reason text,changed_by uuid
);
create unique index meal_once on public.meal_orders(volunteer) where status<>'cancelado';
alter table public.meal_people enable row level security;
alter table public.meal_orders enable row level security;
revoke all on public.meal_people,public.meal_orders from public,anon,authenticated;
alter table public.products add column meal_eligible boolean not null default false;
update public.products set meal_eligible=true where sector='cozinha' and name in ('Hot dog','Pernil');

create function public.team_meals(p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 r text; ev uuid; prod public.products; m public.meal_orders; target text:=p_data->>'status'; rows_json jsonb;
begin
 select role into r from team_members where user_id=auth.uid();
 if r is null or r not in ('admin','entrada','caixa','alimentos','cozinha') then raise exception 'Sem permissão';end if;
 select id into strict ev from events;
 if p_action='add' and r='admin' then
  insert into meal_people(event_id,name) values(ev,trim(p_data->>'name')) on conflict do nothing;
  if not found then raise exception 'Voluntário já cadastrado';end if;
 elsif p_action='options' and r='admin' then
  update products set meal_eligible=(p_data->'ids') ? id::text where sector='cozinha' and not courtesy_eligible and requires_preparation;
 elsif p_action='order' and r<>'cozinha' then
  select * into strict prod from products where id=(p_data->>'food')::uuid and active and meal_eligible and sector='cozinha' and requires_preparation for share;
  perform 1 from meal_people where event_id=ev and id=(p_data->>'person')::uuid;
  if not found then raise exception 'Voluntário inválido';end if;
  insert into meal_orders(volunteer,product_id,name,operator_name)
   values((p_data->>'person')::uuid,prod.id,prod.name,split_part(auth.jwt()->>'email','@',1)) on conflict do nothing;
  if not found then raise exception 'Lanche já solicitado';end if;
 elsif p_action='status' and r in ('admin','cozinha','alimentos') then
  select * into strict m from meal_orders where id=(p_data->>'id')::uuid for update;
  if target is null or not ((m.status='recebido' and target in ('em preparo','cancelado')) or
      (m.status='em preparo' and target in ('pronto','cancelado')) or (m.status='pronto' and target='entregue'))
    then raise exception 'Pedido já atualizado. Confira a fila.';end if;
  if target='cancelado' and nullif(trim(p_data->>'reason'),'') is null then raise exception 'Informe o motivo';end if;
  update meal_orders set status=target,reason=left(p_data->>'reason',300),changed_by=auth.uid(),status_changed_at=now() where id=m.id;
 elsif p_action in ('list','board') then
  select coalesce(jsonb_agg((to_jsonb(o)-'actor'-'changed_by')||jsonb_build_object('recipient',v.name,'sector','cozinha','quantity',1,'price',0,'requires_preparation',true) order by o.id),'[]') into rows_json
   from meal_orders o join meal_people v on v.id=o.volunteer where v.event_id=ev;
  if p_action='board' then return rows_json;end if;
  if r='cozinha' then raise exception 'Sem permissão';end if;
  return jsonb_build_object('items',rows_json,'volunteers',(select coalesce(jsonb_agg(jsonb_build_object('name',name,'id',id) order by name),'[]') from meal_people where event_id=ev),
  'products',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'active',active,'meal_eligible',meal_eligible) order by name),'[]') from products where sector='cozinha' and requires_preparation and not courtesy_eligible));
 else raise exception 'Ação indisponível';end if;
 return '{}'::jsonb;
end $$;
revoke all on function public.team_meals(text,jsonb),public.sell_group(uuid,uuid,jsonb,text,numeric) from public,anon;
grant execute on function public.team_meals(text,jsonb),public.sell_group(uuid,uuid,jsonb,text,numeric) to authenticated;
commit;
