ALTER TABLE `games` ADD `short_code` text;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_games_short_code` ON `games` (`short_code`);