-- Compras a cuotas: precio al contado opcional.
--
-- Permite comparar lo que se paga a plazos con lo que habría costado pagar de
-- una vez y mostrar el coste de financiación. Es opcional: los planes que ya
-- existen quedan sin precio al contado. No cambia ninguna política RLS.

alter table public.installment_plans
  add column if not exists cash_price numeric(14,2);

alter table public.installment_plans
  drop constraint if exists installment_plans_cash_price_check,
  add constraint installment_plans_cash_price_check
    check (cash_price is null or cash_price > 0);
