CREATE TABLE "shifts" (
	"id" serial PRIMARY KEY,
	"user_id" integer NOT NULL,
	"day" text NOT NULL,
	"kind" text DEFAULT 'shift' NOT NULL,
	"from" text DEFAULT '09:00' NOT NULL,
	"to" text DEFAULT '17:00' NOT NULL,
	"car" boolean DEFAULT false NOT NULL,
	"note" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visit_tasks" (
	"id" serial PRIMARY KEY,
	"patient_id" integer NOT NULL,
	"role" text DEFAULT 'nurse' NOT NULL,
	"due_by" text NOT NULL,
	"priority" text DEFAULT 'normal' NOT NULL,
	"minutes" integer DEFAULT 45 NOT NULL,
	"window_from" text DEFAULT '' NOT NULL,
	"window_to" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"status" text DEFAULT 'pool' NOT NULL,
	"staff_id" integer,
	"day" text,
	"seq" integer DEFAULT 0 NOT NULL,
	"planned_time" text,
	"published_at" timestamp with time zone,
	"en_route_at" timestamp with time zone,
	"arrived_at" timestamp with time zone,
	"done_at" timestamp with time zone,
	"reason" text DEFAULT '' NOT NULL,
	"visit_id" integer,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "lat" real;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "lng" real;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "window_from" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "window_to" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "visit_minutes" integer DEFAULT 45 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "shifts_user_day" ON "shifts" ("user_id","day");--> statement-breakpoint
CREATE INDEX "visit_tasks_day_idx" ON "visit_tasks" ("day","staff_id");--> statement-breakpoint
CREATE INDEX "visit_tasks_patient_idx" ON "visit_tasks" ("patient_id","status");--> statement-breakpoint
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "visit_tasks" ADD CONSTRAINT "visit_tasks_patient_id_patients_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "visit_tasks" ADD CONSTRAINT "visit_tasks_staff_id_users_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "visit_tasks" ADD CONSTRAINT "visit_tasks_visit_id_visits_id_fkey" FOREIGN KEY ("visit_id") REFERENCES "visits"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "visit_tasks" ADD CONSTRAINT "visit_tasks_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL;