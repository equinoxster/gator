ALTER TABLE "feeds" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();
--> statement-breakpoint
ALTER TABLE "feeds" ALTER COLUMN "created_at" SET DEFAULT now();
--> statement-breakpoint
ALTER TABLE "feeds" ALTER COLUMN "updated_at" SET DEFAULT now();