-- 007: the company is now AG Builders. Update the default company name only if it was never changed.
UPDATE settings
   SET value = jsonb_set(value, '{name}', '"AG Builders"')
 WHERE key = 'company' AND value->>'name' IN ('AVARA Builders', 'Avara Builders');
