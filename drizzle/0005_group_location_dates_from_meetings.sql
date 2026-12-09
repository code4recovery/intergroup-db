-- The importer dated groups and locations by when it ran; the sheet has no dates for them. Date each
-- one that hasn't changed since by its oldest meeting instead, so the feed's "updated" (the latest of
-- a meeting's, its location's and its group's) isn't the import day for every meeting, and an
-- imported group or location never makes a meeting look newer than it is.
UPDATE groups SET created_at = m.updated, updated_at = m.updated
FROM (SELECT group_id AS id, min(updated_at) AS updated FROM meetings GROUP BY group_id) AS m
WHERE m.id = groups.id
  AND NOT EXISTS (SELECT 1 FROM changes c WHERE c.entity_type = 'group' AND c.entity_id = groups.id AND c.action <> 'import');
--> statement-breakpoint
UPDATE locations SET created_at = m.updated, updated_at = m.updated
FROM (SELECT location_id AS id, min(updated_at) AS updated FROM meetings GROUP BY location_id) AS m
WHERE m.id = locations.id
  AND NOT EXISTS (SELECT 1 FROM changes c WHERE c.entity_type = 'location' AND c.entity_id = locations.id AND c.action <> 'import');
