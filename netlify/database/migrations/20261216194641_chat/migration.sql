CREATE TABLE "messages" (
	"id" serial PRIMARY KEY,
	"patient_id" integer NOT NULL,
	"relative_id" integer,
	"staff_id" integer,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_by_staff_at" timestamp with time zone,
	"read_by_family_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "messages_patient_idx" ON "messages" ("patient_id","created_at");--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_patient_id_patients_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_relative_id_relatives_id_fkey" FOREIGN KEY ("relative_id") REFERENCES "relatives"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_staff_id_users_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "users"("id") ON DELETE SET NULL;