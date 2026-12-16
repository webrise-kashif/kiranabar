-- Store Pakistani mobile numbers internationally ("+923001234567"), the
-- format checkout now saves, so a customer's older orders still match their
-- new ones by phone. Numbers that aren't recognisably a Pakistani mobile
-- (landlines, other countries, typos) are left exactly as they were.
UPDATE "orders"
SET "shipping_phone" = regexp_replace(
  regexp_replace("shipping_phone", '[[:space:]-]', '', 'g'),
  '^(\+92|0092|92|0)?(3[0-9]{9})$',
  '+92\2'
)
WHERE regexp_replace("shipping_phone", '[[:space:]-]', '', 'g') ~ '^(\+92|0092|92|0)?3[0-9]{9}$';
