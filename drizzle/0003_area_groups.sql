CREATE TABLE `area_groups` (
	`service_number` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`city` text,
	`district` text,
	`status` text,
	`record` text NOT NULL,
	`synced_at` text NOT NULL
);
