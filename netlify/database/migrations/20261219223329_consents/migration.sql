CREATE TABLE "consents" (
	"id" serial PRIMARY KEY,
	"patient_id" integer NOT NULL,
	"kind" text NOT NULL,
	"relative_id" integer,
	"level" text,
	"given_by" text DEFAULT 'patient' NOT NULL,
	"rep_name" text DEFAULT '' NOT NULL,
	"method" text NOT NULL,
	"signature" text,
	"note" text DEFAULT '' NOT NULL,
	"given_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recorded_by" integer,
	"revoked_at" timestamp with time zone,
	"revoked_by" integer
);
--> statement-breakpoint
ALTER TABLE "patient_relatives" ADD COLUMN "access_level" text DEFAULT 'visit' NOT NULL;--> statement-breakpoint
CREATE INDEX "consents_patient_idx" ON "consents" ("patient_id");--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_patient_id_patients_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_relative_id_relatives_id_fkey" FOREIGN KEY ("relative_id") REFERENCES "relatives"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_recorded_by_users_id_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_revoked_by_users_id_fkey" FOREIGN KEY ("revoked_by") REFERENCES "users"("id") ON DELETE SET NULL;