-- AlterTable
ALTER TABLE `order_items` ADD COLUMN `turnaroundCodeSnapshot` VARCHAR(40) NULL,
    ADD COLUMN `turnaroundDurationLabelSnapshot` VARCHAR(40) NULL,
    ADD COLUMN `turnaroundNameSnapshot` VARCHAR(120) NULL;

-- AlterTable
ALTER TABLE `orders` ADD COLUMN `estimatedReadyAtStoreAt` DATETIME(3) NULL,
    ADD COLUMN `productionSlotId` VARCHAR(191) NULL,
    ADD COLUMN `productionStartedAt` DATETIME(3) NULL,
    ADD COLUMN `turnaroundCodeSnapshot` VARCHAR(40) NULL,
    ADD COLUMN `turnaroundDurationUnitSnapshot` VARCHAR(16) NULL,
    ADD COLUMN `turnaroundDurationValueSnapshot` INTEGER NULL,
    ADD COLUMN `turnaroundNameSnapshot` VARCHAR(120) NULL,
    ADD COLUMN `turnaroundPackageId` VARCHAR(191) NULL,
    ADD COLUMN `turnaroundPricePerKgSnapshot` INTEGER NULL;

-- CreateTable
CREATE TABLE `turnaround_packages` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `durationLabel` VARCHAR(40) NOT NULL,
    `displayName` VARCHAR(120) NOT NULL,
    `group` ENUM('DAILY', 'EXPRESS_HOURLY') NOT NULL,
    `durationUnit` VARCHAR(16) NOT NULL,
    `durationValue` INTEGER NOT NULL,
    `pricePerKg` INTEGER NOT NULL,
    `isRecommended` BOOLEAN NOT NULL DEFAULT false,
    `eligibleServiceIdsJson` TEXT NULL,
    `maxWeightKg` DECIMAL(10, 2) NULL,
    `slotQuota` INTEGER NOT NULL DEFAULT 10,
    `lastOrderTime` VARCHAR(5) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `turnaround_packages_code_key`(`code`),
    INDEX `turnaround_packages_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `production_slots` (
    `id` VARCHAR(191) NOT NULL,
    `packageId` VARCHAR(191) NOT NULL,
    `slotDate` VARCHAR(10) NOT NULL,
    `startTime` VARCHAR(5) NOT NULL,
    `endTime` VARCHAR(5) NOT NULL,
    `quota` INTEGER NOT NULL,
    `usedCount` INTEGER NOT NULL DEFAULT 0,
    `isBlocked` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `production_slots_slotDate_packageId_idx`(`slotDate`, `packageId`),
    UNIQUE INDEX `production_slots_packageId_slotDate_startTime_endTime_key`(`packageId`, `slotDate`, `startTime`, `endTime`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `production_slot_reservations` (
    `id` VARCHAR(191) NOT NULL,
    `productionSlotId` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `status` ENUM('ACTIVE', 'RELEASED', 'COMPLETED') NOT NULL DEFAULT 'ACTIVE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `releasedAt` DATETIME(3) NULL,

    INDEX `production_slot_reservations_productionSlotId_status_idx`(`productionSlotId`, `status`),
    INDEX `production_slot_reservations_orderId_status_idx`(`orderId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `production_slots` ADD CONSTRAINT `production_slots_packageId_fkey` FOREIGN KEY (`packageId`) REFERENCES `turnaround_packages`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `production_slot_reservations` ADD CONSTRAINT `production_slot_reservations_productionSlotId_fkey` FOREIGN KEY (`productionSlotId`) REFERENCES `production_slots`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `production_slot_reservations` ADD CONSTRAINT `production_slot_reservations_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_turnaroundPackageId_fkey` FOREIGN KEY (`turnaroundPackageId`) REFERENCES `turnaround_packages`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_productionSlotId_fkey` FOREIGN KEY (`productionSlotId`) REFERENCES `production_slots`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
