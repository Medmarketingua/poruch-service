CREATE TABLE "orders" (
	"id" serial PRIMARY KEY,
	"order_id" text NOT NULL UNIQUE,
	"patient_id" integer NOT NULL,
	"relative_id" integer,
	"kind" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'UAH' NOT NULL,
	"description" text NOT NULL,
	"status" text DEFAULT 'created' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" serial PRIMARY KEY,
	"liqpay_payment_id" text NOT NULL UNIQUE,
	"order_id" text NOT NULL,
	"patient_id" integer NOT NULL,
	"amount" real NOT NULL,
	"currency" text NOT NULL,
	"status" text NOT NULL,
	"action" text DEFAULT '' NOT NULL,
	"sandbox" boolean DEFAULT false NOT NULL,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "monthly_fee" integer;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "paid_until" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "orders_patient_idx" ON "orders" ("patient_id");--> statement-breakpoint
CREATE INDEX "payments_patient_idx" ON "payments" ("patient_id","created_at");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_patient_id_patients_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_relative_id_relatives_id_fkey" FOREIGN KEY ("relative_id") REFERENCES "relatives"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_patient_id_patients_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE;