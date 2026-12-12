CREATE TABLE `inbox` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text DEFAULT 'wechat' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`dedup` text NOT NULL,
	`handled` integer DEFAULT false NOT NULL,
	`lesson_id` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inbox_dedup_unique` ON `inbox` (`dedup`);--> statement-breakpoint
CREATE INDEX `inbox_pending` ON `inbox` (`handled`,`id`);--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`deck_id` integer NOT NULL,
	`page` integer DEFAULT 0 NOT NULL,
	`date` text DEFAULT '' NOT NULL,
	`correct` integer DEFAULT false NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`deck_id`) REFERENCES `courseware`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `reviews_deck` ON `reviews` (`deck_id`,`page`);--> statement-breakpoint
ALTER TABLE `courseware` ADD `lesson_id` integer DEFAULT 0 NOT NULL;