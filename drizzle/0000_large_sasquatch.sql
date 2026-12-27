CREATE TABLE `games` (
	`id` text PRIMARY KEY NOT NULL,
	`secret_hash` text NOT NULL,
	`display_code` text NOT NULL,
	`document` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_games_display_code` ON `games` (`display_code`);