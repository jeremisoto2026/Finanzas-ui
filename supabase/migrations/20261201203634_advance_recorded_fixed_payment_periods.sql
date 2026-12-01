-- Repair active fixed payments whose next_due_on still points to a period
-- that already has a fixed_payment_records row. No transaction or payment record
-- is inserted, changed, or deleted by this one-time reconciliation.
UPDATE public.fixed_payments fp
SET next_due_on = CASE fp.frequency
  WHEN 'weekly' THEN (fp.next_due_on + interval '7 days')::date
  WHEN 'biweekly' THEN (fp.next_due_on + interval '14 days')::date
  WHEN 'monthly' THEN (fp.next_due_on + interval '1 month')::date
  WHEN 'quarterly' THEN (fp.next_due_on + interval '3 months')::date
  WHEN 'yearly' THEN (fp.next_due_on + interval '1 year')::date
  ELSE fp.next_due_on
END,
updated_at = now()
WHERE fp.status = 'active'
  AND fp.next_due_on IS NOT NULL
  AND fp.frequency IN ('weekly', 'biweekly', 'monthly', 'quarterly', 'yearly')
  AND EXISTS (
    SELECT 1
    FROM public.fixed_payment_records fr
    WHERE fr.fixed_payment_id = fp.id
      AND fr.user_id = fp.user_id
      AND fr.period_key = fp.next_due_on
  );
