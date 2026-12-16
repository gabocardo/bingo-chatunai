begin;
alter table public.products add column courtesy_eligible boolean generated always as (sector='cozinha' and name in ('Água','Coca-Cola','Coca-Cola Zero','Guaraná','Guaraná Zero','Suco de uva')) stored;
alter table public.items add column courtesy boolean not null default false;
create unique index one_drink on public.items(ticket_id) where courtesy and status<>'cancelado';
create function public.drink_guard() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if tg_table_name='benefit_claims' then
  if new.benefit='drink' and not exists(select from public.items where ticket_id=new.ticket_id and courtesy and status='entregue') then raise exception 'Escolha a bebida no pedido e confirme pela cozinha'; end if;
 elsif old.courtesy then
  if old.status='entregue' then raise exception 'Cortesia já entregue'; end if;
  if new.status='entregue' then insert into public.benefit_claims(ticket_id,benefit,actor) values(new.ticket_id,'drink',auth.uid()); end if;
 end if;
 return new;
end $$;
create trigger drink_delivery after update of status on public.items for each row when(old.courtesy) execute function public.drink_guard();
create trigger drink_check before insert on public.benefit_claims for each row execute function public.drink_guard();
create function public.submit_with_drink(p_request uuid,p_ticket uuid,p_lines jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 payload_input jsonb:=jsonb_build_object('action','drink','ticket',p_ticket,'lines',p_lines);
 req public.sale_requests; p public.products; gift jsonb; other_lines jsonb; total numeric:=0; order_key uuid:=gen_random_uuid();
begin
 if not exists(select from public.team_members where user_id=auth.uid() and role in ('admin','entrada','caixa','alimentos')) then raise exception 'Sem permissão'; end if;
 insert into public.sale_requests(id,actor,payload) values(p_request,auth.uid(),payload_input) on conflict do nothing;
 select * into strict req from public.sale_requests where id=p_request for update;
 if req.actor<>auth.uid() or req.payload<>payload_input then raise exception 'Pedido divergente'; end if;
 if req.result is not null then return req.result; end if;
 perform 1 from public.tickets where id=p_ticket and paid and not available and not closed for update;
 if not found then raise exception 'Comanda indisponível'; end if;
 if exists(select from public.benefit_claims where ticket_id=p_ticket and benefit='drink') or exists(select from public.items where ticket_id=p_ticket and courtesy and status<>'cancelado') then raise exception 'Cortesia já lançada. Atualize a comanda.'; end if;
 select value into strict gift from jsonb_array_elements(p_lines) where value->>'courtesy'='true';
 select * into p from public.products where id=(gift->>'product_id')::uuid and active and courtesy_eligible for share;
 if not found or gift->>'quantity' is distinct from '1' or gift->>'table_number' !~ '^[1-9][0-9]{0,3}$' then raise exception 'Cortesia inválida'; end if;
 select jsonb_agg(value) into other_lines from jsonb_array_elements(p_lines) where value->>'courtesy' is distinct from 'true';
 if other_lines is not null then total:=(public.submit_cart(order_key,p_ticket,other_lines)->>'total')::numeric; end if;
 perform set_config('bingo.table_number',coalesce(gift->>'table_number',''),true);
 perform set_config('bingo.order_id',order_key::text,true);
 insert into public.items(ticket_id,product_id,name,sector,quantity,price,actor,status,courtesy) values(p_ticket,p.id,p.name,'cozinha',1,0,auth.uid(),'pronto',true);
 insert into public.audit_log(actor,action,ticket_id,details) values(auth.uid(),'drink_order',p_ticket,payload_input);
 req.result:=jsonb_build_object('total',total,'pedido',p_request);
 update public.sale_requests set result=req.result where id=p_request;
 return req.result;
end $$;
revoke all on function public.submit_with_drink(uuid,uuid,jsonb) from public,anon;
grant execute on function public.submit_with_drink(uuid,uuid,jsonb) to authenticated;
commit;
