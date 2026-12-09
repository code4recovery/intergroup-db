-- GSO / Area service numbers are nine digits, zero-padded. Pad any saved number that is 1–8 digits.
-- Anything else is left alone; the group form will ask for a valid number the next time it's saved.
UPDATE groups
SET area_id = substr('000000000' || trim(area_id), -9, 9)
WHERE trim(area_id) <> ''
  AND trim(area_id) NOT GLOB '*[^0-9]*'
  AND length(trim(area_id)) < 9;
