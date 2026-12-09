CREATE TABLE "pageEditSubmissionProps" (
	"submissionId" uuid PRIMARY KEY,
	"title" varchar(255),
	"description" varchar(255),
	"tags" text[]
);
--> statement-breakpoint
CREATE TABLE "pageManagers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"pageId" uuid NOT NULL,
	"userId" uuid,
	"groupId" uuid,
	CONSTRAINT "pageManagers_manager_check" CHECK (num_nonnulls("userId", "groupId") = 1)
);
--> statement-breakpoint
ALTER TABLE "pages" ADD COLUMN "isManaged" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "pageManagers_page_user_idx" ON "pageManagers" ("pageId","userId");--> statement-breakpoint
CREATE UNIQUE INDEX "pageManagers_page_group_idx" ON "pageManagers" ("pageId","groupId");--> statement-breakpoint
CREATE INDEX "pageManagers_userId_idx" ON "pageManagers" ("userId");--> statement-breakpoint
CREATE INDEX "pageManagers_groupId_idx" ON "pageManagers" ("groupId");--> statement-breakpoint
ALTER TABLE "pageEditSubmissionProps" ADD CONSTRAINT "pageEditSubmissionProps_40oaUUvkWSsO_fkey" FOREIGN KEY ("submissionId") REFERENCES "pageEditSubmissions"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pageManagers" ADD CONSTRAINT "pageManagers_pageId_pages_id_fkey" FOREIGN KEY ("pageId") REFERENCES "pages"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pageManagers" ADD CONSTRAINT "pageManagers_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pageManagers" ADD CONSTRAINT "pageManagers_groupId_groups_id_fkey" FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE CASCADE;