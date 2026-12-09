-- The importer stored the sheet's "Updated" dates as midnight UTC, which is the afternoon before in
-- California. Store them as midnight in California instead (UTC+8, or UTC+7 in daylight saving time).
-- Only imported values are exactly midnight UTC.
-- Daylight saving time (midnight on the changeover days is still the old offset):
--   2007 on: after the second Sunday in March, through the first Sunday in November
--   before:  after the first Sunday in April, through the last Sunday in October
UPDATE meetings
SET updated_at = datetime(substr(updated_at, 1, 10), CASE
  WHEN substr(updated_at, 1, 4) >= '2007'
    AND substr(updated_at, 1, 10) > date(substr(updated_at, 1, 4) || '-03-01', 'weekday 0', '+7 days')
    AND substr(updated_at, 1, 10) <= date(substr(updated_at, 1, 4) || '-11-01', 'weekday 0') THEN '+7 hours'
  WHEN substr(updated_at, 1, 4) < '2007'
    AND substr(updated_at, 1, 10) > date(substr(updated_at, 1, 4) || '-04-01', 'weekday 0')
    AND substr(updated_at, 1, 10) <= date(substr(updated_at, 1, 4) || '-10-25', 'weekday 0') THEN '+7 hours'
  ELSE '+8 hours'
END)
WHERE updated_at LIKE '% 00:00:00';
--> statement-breakpoint
UPDATE meetings
SET created_at = datetime(substr(created_at, 1, 10), CASE
  WHEN substr(created_at, 1, 4) >= '2007'
    AND substr(created_at, 1, 10) > date(substr(created_at, 1, 4) || '-03-01', 'weekday 0', '+7 days')
    AND substr(created_at, 1, 10) <= date(substr(created_at, 1, 4) || '-11-01', 'weekday 0') THEN '+7 hours'
  WHEN substr(created_at, 1, 4) < '2007'
    AND substr(created_at, 1, 10) > date(substr(created_at, 1, 4) || '-04-01', 'weekday 0')
    AND substr(created_at, 1, 10) <= date(substr(created_at, 1, 4) || '-10-25', 'weekday 0') THEN '+7 hours'
  ELSE '+8 hours'
END)
WHERE created_at LIKE '% 00:00:00';
