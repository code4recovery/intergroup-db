ALTER TABLE `users` ADD `deleted_at` text;--> statement-breakpoint
-- Users removed before soft delete had their email renamed to removed-<id>-<email>. Mark them
-- deleted, and give back the original email unless someone has since signed up with it.
UPDATE `users` SET `deleted_at` = `updated_at` WHERE `email` LIKE 'removed-%';--> statement-breakpoint
UPDATE `users` SET `email` = substr(`email`, length('removed-' || `id` || '-') + 1)
WHERE `email` LIKE 'removed-' || `id` || '-%'
  AND NOT EXISTS (SELECT 1 FROM `users` u2 WHERE u2.`email` = substr(`users`.`email`, length('removed-' || `users`.`id` || '-') + 1));
