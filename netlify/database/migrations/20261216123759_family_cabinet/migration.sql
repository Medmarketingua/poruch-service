CREATE TYPE "patient_status" AS ENUM('onboarding', 'active', 'paused', 'ended');--> statement-breakpoint
CREATE TYPE "visit_status" AS ENUM('ok', 'attention', 'alert');--> statement-breakpoint
CREATE TABLE "patient_relatives" (
	"patient_id" integer,
	"relative_id" integer,
	"relation" text DEFAULT '' NOT NULL,
	CONSTRAINT "patient_relatives_pkey" PRIMARY KEY("patient_id","relative_id")
);
--> statement-breakpoint
CREATE TABLE "patients" (
	"id" serial PRIMARY KEY,
	"full_name" text NOT NULL,
	"birth_year" integer,
	"address" text DEFAULT '' NOT NULL,
	"area" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"package_id" integer,
	"nurse_id" integer,
	"doctor_id" integer,
	"lead_id" integer,
	"status" "patient_status" DEFAULT 'onboarding'::"patient_status" NOT NULL,
	"diagnoses" text DEFAULT '' NOT NULL,
	"medications" text DEFAULT '' NOT NULL,
	"care_plan" text DEFAULT '' NOT NULL,
	"bp_target" text DEFAULT '' NOT NULL,
	"internal_note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "relatives" (
	"id" serial PRIMARY KEY,
	"email" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"country" text DEFAULT '' NOT NULL,
	"password_hash" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visits" (
	"id" serial PRIMARY KEY,
	"patient_id" integer NOT NULL,
	"staff_id" integer,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone,
	"status" "visit_status" DEFAULT 'ok'::"visit_status" NOT NULL,
	"bp_sys" integer,
	"bp_dia" integer,
	"pulse" integer,
	"glucose" real,
	"spo2" integer,
	"temperature" real,
	"weight" real,
	"done" text DEFAULT '' NOT NULL,
	"wellbeing" text DEFAULT '' NOT NULL,
	"meds_note" text DEFAULT '' NOT NULL,
	"family_action" text DEFAULT '' NOT NULL,
	"next_visit_at" timestamp with time zone,
	"doctor_comment" text DEFAULT '' NOT NULL,
	"doctor_reviewed_at" timestamp with time zone,
	"published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "visits_patient_idx" ON "visits" ("patient_id","started_at");--> statement-breakpoint
ALTER TABLE "patient_relatives" ADD CONSTRAINT "patient_relatives_patient_id_patients_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "patient_relatives" ADD CONSTRAINT "patient_relatives_relative_id_relatives_id_fkey" FOREIGN KEY ("relative_id") REFERENCES "relatives"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_package_id_packages_id_fkey" FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_nurse_id_users_id_fkey" FOREIGN KEY ("nurse_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_doctor_id_users_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "patients" ADD CONSTRAINT "patients_lead_id_leads_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_patient_id_patients_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_staff_id_users_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "users"("id") ON DELETE SET NULL;