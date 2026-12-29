CREATE TABLE `group_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source_id` integer NOT NULL,
	`kind` text DEFAULT 'other' NOT NULL,
	`subject` text DEFAULT '' NOT NULL,
	`day` text DEFAULT '' NOT NULL,
	`text` text DEFAULT '' NOT NULL,
	`due` text DEFAULT '' NOT NULL,
	`cancelled_by` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`source_id`) REFERENCES `group_sources`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `group_day` ON `group_entries` (`kind`,`day`);--> statement-breakpoint
CREATE INDEX `group_origin` ON `group_entries` (`source_id`);--> statement-breakpoint
CREATE TABLE `group_sources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`message_id` text NOT NULL,
	`channel` text DEFAULT '' NOT NULL,
	`recorded_at` integer DEFAULT 0 NOT NULL,
	`original` text DEFAULT '' NOT NULL,
	`delivery` text DEFAULT 'local' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `group_sources_message_id_unique` ON `group_sources` (`message_id`);--> statement-breakpoint
CREATE INDEX `group_delivery` ON `group_sources` (`delivery`,`id`);