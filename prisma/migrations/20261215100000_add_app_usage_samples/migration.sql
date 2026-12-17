-- CreateTable
CREATE TABLE "app_usage_samples" (
    "id" SERIAL NOT NULL,
    "pc_name" VARCHAR(100) NOT NULL,
    "user_name" VARCHAR(100) NOT NULL,
    "app_name" VARCHAR(150) NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,
    "window_end" TIMESTAMP(3) NOT NULL,
    "running_sec" INTEGER NOT NULL,
    "active_sec" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_usage_samples_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "app_usage_samples_window_start_idx" ON "app_usage_samples"("window_start");

-- CreateIndex
CREATE INDEX "app_usage_samples_pc_name_window_start_idx" ON "app_usage_samples"("pc_name", "window_start");
