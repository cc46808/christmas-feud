CREATE TABLE `displays` (
	`game_id` text NOT NULL,
	`session_id` text NOT NULL,
	`report` text NOT NULL,
	`last_seen` integer NOT NULL,
	PRIMARY KEY(`game_id`, `session_id`)
);
--> statement-breakpoint
ALTER TABLE `games` ADD `draft_document` text;--> statement-breakpoint
ALTER TABLE `games` ADD `draft_revision` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `games` ADD `config_revision` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `games` ADD `draft_updated_at` integer;