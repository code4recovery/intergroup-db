ALTER TABLE `locations` ADD `geocoded_latitude` real;--> statement-breakpoint
ALTER TABLE `locations` ADD `geocoded_longitude` real;--> statement-breakpoint
-- Existing pins came from geocoding (the import), so they start as their own geocoded point.
UPDATE `locations` SET `geocoded_latitude` = `latitude`, `geocoded_longitude` = `longitude`;
