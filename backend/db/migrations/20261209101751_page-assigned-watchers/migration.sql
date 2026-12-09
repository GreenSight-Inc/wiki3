CREATE TABLE "pageAssignedWatchers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"pageId" uuid NOT NULL,
	"userId" uuid,
	"groupId" uuid,
	CONSTRAINT "pageAssignedWatchers_watcher_check" CHECK (num_nonnulls("userId", "groupId") = 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "pageAssignedWatchers_page_user_idx" ON "pageAssignedWatchers" ("pageId","userId");--> statement-breakpoint
CREATE UNIQUE INDEX "pageAssignedWatchers_page_group_idx" ON "pageAssignedWatchers" ("pageId","groupId");--> statement-breakpoint
CREATE INDEX "pageAssignedWatchers_userId_idx" ON "pageAssignedWatchers" ("userId");--> statement-breakpoint
CREATE INDEX "pageAssignedWatchers_groupId_idx" ON "pageAssignedWatchers" ("groupId");--> statement-breakpoint
ALTER TABLE "pageAssignedWatchers" ADD CONSTRAINT "pageAssignedWatchers_pageId_pages_id_fkey" FOREIGN KEY ("pageId") REFERENCES "pages"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pageAssignedWatchers" ADD CONSTRAINT "pageAssignedWatchers_userId_users_id_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pageAssignedWatchers" ADD CONSTRAINT "pageAssignedWatchers_groupId_groups_id_fkey" FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE CASCADE;