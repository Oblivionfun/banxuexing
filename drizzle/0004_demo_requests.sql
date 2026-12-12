CREATE TABLE `demo_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`request_key` text NOT NULL,
	`organization` text NOT NULL,
	`contact` text NOT NULL,
	`topic` text NOT NULL,
	`handled` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `demo_requests_request_key_unique` ON `demo_requests` (`request_key`);