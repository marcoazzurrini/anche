ALTER TABLE `cards` ADD `suspended` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `change_sets` ADD `duration` integer;--> statement-breakpoint
ALTER TABLE `decks` ADD `parent_id` text;--> statement-breakpoint
ALTER TABLE `notes` ADD `tags` text DEFAULT '' NOT NULL;