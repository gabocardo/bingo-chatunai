begin;
create or replace function public.cancel_tab_item(p_ticket uuid,p_item uuid,p_reason text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare t public.tickets; i public.items;
begin
 if not exists(select 1 from public.team_members where user_id=auth.uid() and role in ('admin','caixa')) then
   raise exception 'Apenas Caixa e Administração';
 end if;
 if nullif(btrim(p_reason),'') is null or length(p_reason)>300 then raise exception 'Informe o motivo em até 300 caracteres'; end if;
 select * into t from public.tickets where id=p_ticket for update;
 if not found or t.closed or t.available then raise exception 'Comanda indisponível'; end if;
 select * into i from public.items where ticket_id=t.id and id=p_item for update;
 if not found or i.status='cancelado' or i.paid_amount is distinct from 0 then raise exception 'Item indisponível ou com pagamento. Atualize a comanda.'; end if;
 update public.items set status='cancelado',reason=btrim(p_reason) where id=i.id;
 insert into public.audit_log(actor,action,ticket_id,details)
 values(auth.uid(),'status',t.id,jsonb_build_object('item_before',to_jsonb(i),'input',jsonb_build_object('item_id',i.id,'status','cancelado','reason',btrim(p_reason),'source','comanda')));
end $$;
revoke all on function public.cancel_tab_item(uuid,uuid,text) from public,anon;
grant execute on function public.cancel_tab_item(uuid,uuid,text) to authenticated;
commit;
