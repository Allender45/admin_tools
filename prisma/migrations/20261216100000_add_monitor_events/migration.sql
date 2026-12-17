-- CreateTable
CREATE TABLE "monitor_events" (
    "id" SERIAL NOT NULL,
    "pc_name" VARCHAR(100) NOT NULL,
    "user_name" VARCHAR(150),
    "kind" VARCHAR(20) NOT NULL,
    "type" VARCHAR(30) NOT NULL,
    "name" VARCHAR(255),
    "path" TEXT,
    "url" TEXT,
    "title" TEXT,
    "pid" INTEGER,
    "event_time" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "monitor_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "monitor_events_event_time_idx" ON "monitor_events"("event_time");

-- CreateIndex
CREATE INDEX "monitor_events_pc_name_event_time_idx" ON "monitor_events"("pc_name", "event_time");
