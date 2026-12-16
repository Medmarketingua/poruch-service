ALTER TABLE "relatives" ADD COLUMN "tg_chat_id" text;--> statement-breakpoint
ALTER TABLE "relatives" ADD COLUMN "tg_code" text;--> statement-breakpoint
ALTER TABLE "relatives" ADD COLUMN "tg_code_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "tg_chat_id" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "tg_code" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "tg_code_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "visits" ADD COLUMN "notified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "relatives" ADD CONSTRAINT "relatives_tg_code_key" UNIQUE("tg_code");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_tg_code_key" UNIQUE("tg_code");