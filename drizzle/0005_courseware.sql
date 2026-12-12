CREATE TABLE `courseware` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`pages` text DEFAULT '[]' NOT NULL,
	`published` integer DEFAULT false NOT NULL,
	`job_id` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
