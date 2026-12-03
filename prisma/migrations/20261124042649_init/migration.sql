-- CreateTable
CREATE TABLE `user` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `emailVerified` BOOLEAN NOT NULL DEFAULT false,
    `image` TEXT NULL,
    `phone` VARCHAR(32) NULL,
    `role` ENUM('CUSTOMER', 'ADMIN') NOT NULL DEFAULT 'CUSTOMER',
    `defaultFragrance` VARCHAR(80) NULL DEFAULT 'Tanpa pewangi',
    `defaultCareNote` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_email_key`(`email`),
    INDEX `user_role_idx`(`role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `session` (
    `id` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `token` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `ipAddress` VARCHAR(64) NULL,
    `userAgent` TEXT NULL,
    `userId` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `session_token_key`(`token`),
    INDEX `session_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `account` (
    `id` VARCHAR(191) NOT NULL,
    `accountId` VARCHAR(255) NOT NULL,
    `providerId` VARCHAR(64) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `accessToken` TEXT NULL,
    `refreshToken` TEXT NULL,
    `idToken` TEXT NULL,
    `accessTokenExpiresAt` DATETIME(3) NULL,
    `refreshTokenExpiresAt` DATETIME(3) NULL,
    `scope` TEXT NULL,
    `password` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `account_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `verification` (
    `id` VARCHAR(191) NOT NULL,
    `identifier` VARCHAR(255) NOT NULL,
    `value` TEXT NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NULL,

    INDEX `verification_identifier_idx`(`identifier`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `customer_addresses` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(60) NOT NULL,
    `recipientName` VARCHAR(120) NOT NULL,
    `phone` VARCHAR(32) NOT NULL,
    `streetAddress` TEXT NOT NULL,
    `kelurahan` VARCHAR(120) NOT NULL,
    `kecamatan` VARCHAR(120) NOT NULL,
    `postalCode` VARCHAR(16) NOT NULL,
    `zoneId` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `isDefault` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `customer_addresses_userId_idx`(`userId`),
    INDEX `customer_addresses_zoneId_idx`(`zoneId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `store_settings` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'default',
    `storeName` VARCHAR(120) NOT NULL DEFAULT 'Cleanly',
    `tagline` VARCHAR(191) NOT NULL DEFAULT 'Titip cucian dari rumah.',
    `logoUrl` VARCHAR(500) NULL,
    `heroImage1Url` VARCHAR(500) NULL,
    `heroImage2Url` VARCHAR(500) NULL,
    `heroImage3Url` VARCHAR(500) NULL,
    `towelsImageUrl` VARCHAR(500) NULL,
    `rackImageUrl` VARCHAR(500) NULL,
    `careImageUrl` VARCHAR(500) NULL,
    `basketImageUrl` VARCHAR(500) NULL,
    `address` TEXT NOT NULL,
    `phone` VARCHAR(32) NULL,
    `whatsappNumber` VARCHAR(32) NULL,
    `email` VARCHAR(191) NULL,
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta',
    `allowCash` BOOLEAN NOT NULL DEFAULT true,
    `allowDigital` BOOLEAN NOT NULL DEFAULT true,
    `allowSelfDropoff` BOOLEAN NOT NULL DEFAULT true,
    `allowPickupDelivery` BOOLEAN NOT NULL DEFAULT true,
    `returnOnRejectFree` BOOLEAN NOT NULL DEFAULT true,
    `isDemoMode` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `store_operating_hours` (
    `id` VARCHAR(191) NOT NULL,
    `storeSettingId` VARCHAR(191) NOT NULL DEFAULT 'default',
    `dayOfWeek` INTEGER NOT NULL,
    `isOpen` BOOLEAN NOT NULL DEFAULT true,
    `openTime` VARCHAR(5) NOT NULL,
    `closeTime` VARCHAR(5) NOT NULL,

    UNIQUE INDEX `store_operating_hours_storeSettingId_dayOfWeek_key`(`storeSettingId`, `dayOfWeek`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `store_holidays` (
    `id` VARCHAR(191) NOT NULL,
    `storeSettingId` VARCHAR(191) NOT NULL DEFAULT 'default',
    `holidayDate` VARCHAR(10) NOT NULL,
    `reason` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `store_holidays_storeSettingId_holidayDate_key`(`storeSettingId`, `holidayDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `laundry_services` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `description` TEXT NOT NULL,
    `pricingUnit` ENUM('KG', 'ITEM') NOT NULL,
    `priceAmount` INTEGER NOT NULL,
    `minimumQty` DECIMAL(10, 2) NOT NULL,
    `estimatedHours` INTEGER NOT NULL,
    `expressAvailable` BOOLEAN NOT NULL DEFAULT false,
    `expressPriceAmount` INTEGER NULL,
    `expressHours` INTEGER NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `laundry_services_slug_key`(`slug`),
    INDEX `laundry_services_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `service_zones` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `kelurahanList` TEXT NOT NULL,
    `postalCodes` TEXT NOT NULL,
    `pickupFee` INTEGER NOT NULL,
    `deliveryFee` INTEGER NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `service_zones_name_key`(`name`),
    INDEX `service_zones_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `slot_templates` (
    `id` VARCHAR(191) NOT NULL,
    `zoneId` VARCHAR(191) NOT NULL,
    `tripType` ENUM('PICKUP', 'DELIVERY') NOT NULL,
    `startTime` VARCHAR(5) NOT NULL,
    `endTime` VARCHAR(5) NOT NULL,
    `capacity` INTEGER NOT NULL DEFAULT 3,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `slot_templates_zoneId_tripType_isActive_idx`(`zoneId`, `tripType`, `isActive`),
    UNIQUE INDEX `slot_templates_zoneId_tripType_startTime_endTime_key`(`zoneId`, `tripType`, `startTime`, `endTime`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `schedule_slots` (
    `id` VARCHAR(191) NOT NULL,
    `templateId` VARCHAR(191) NULL,
    `zoneId` VARCHAR(191) NOT NULL,
    `slotDate` VARCHAR(10) NOT NULL,
    `tripType` ENUM('PICKUP', 'DELIVERY') NOT NULL,
    `startTime` VARCHAR(5) NOT NULL,
    `endTime` VARCHAR(5) NOT NULL,
    `capacity` INTEGER NOT NULL,
    `reservedCount` INTEGER NOT NULL DEFAULT 0,
    `isBlocked` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `schedule_slots_slotDate_tripType_zoneId_idx`(`slotDate`, `tripType`, `zoneId`),
    UNIQUE INDEX `schedule_slots_zoneId_slotDate_tripType_startTime_endTime_key`(`zoneId`, `slotDate`, `tripType`, `startTime`, `endTime`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `slot_reservations` (
    `id` VARCHAR(191) NOT NULL,
    `slotId` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `tripId` VARCHAR(191) NULL,
    `status` ENUM('ACTIVE', 'RELEASED', 'COMPLETED') NOT NULL DEFAULT 'ACTIVE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `releasedAt` DATETIME(3) NULL,

    INDEX `slot_reservations_slotId_status_idx`(`slotId`, `status`),
    INDEX `slot_reservations_orderId_status_idx`(`orderId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `orders` (
    `id` VARCHAR(191) NOT NULL,
    `orderNumber` VARCHAR(40) NOT NULL,
    `idempotencyKey` VARCHAR(120) NULL,
    `customerId` VARCHAR(191) NULL,
    `customerName` VARCHAR(120) NOT NULL,
    `customerPhone` VARCHAR(32) NOT NULL,
    `customerEmail` VARCHAR(191) NULL,
    `sourceChannel` ENUM('ONLINE', 'WALK_IN_CASHIER') NOT NULL DEFAULT 'ONLINE',
    `fulfillmentMode` ENUM('PICKUP_DELIVERY', 'SELF_DROPOFF') NOT NULL,
    `paymentMethod` ENUM('DIGITAL', 'CASH') NOT NULL,
    `laundryStatus` ENUM('SUBMITTED', 'AWAITING_DROPOFF', 'PICKUP_CONFIRMED', 'PICKED_UP', 'RECEIVED_AT_STORE', 'AWAITING_APPROVAL', 'REVISION_REQUESTED', 'APPROVED', 'IN_PROCESS', 'READY_FOR_PICKUP', 'READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED', 'RETURNED_UNPROCESSED') NOT NULL,
    `paymentStatus` ENUM('ESTIMATED', 'AWAITING_WEIGHING', 'PENDING_APPROVAL', 'UNPAID_CASH', 'AWAITING_DIGITAL_PAYMENT', 'DIGITAL_PENDING', 'PAID_CASH', 'PAID_DIGITAL', 'FAILED_OR_EXPIRED', 'REFUNDED_OR_ADJUSTED', 'VOID') NOT NULL,
    `zoneId` VARCHAR(191) NULL,
    `zoneNameSnapshot` VARCHAR(120) NULL,
    `addressLabelSnapshot` VARCHAR(60) NULL,
    `recipientNameSnapshot` VARCHAR(120) NULL,
    `streetAddressSnapshot` TEXT NULL,
    `kelurahanSnapshot` VARCHAR(120) NULL,
    `kecamatanSnapshot` VARCHAR(120) NULL,
    `postalCodeSnapshot` VARCHAR(16) NULL,
    `addressNotesSnapshot` TEXT NULL,
    `fragrancePreference` VARCHAR(80) NOT NULL DEFAULT 'Tanpa pewangi',
    `careNotes` TEXT NULL,
    `pickupFeeSnapshot` INTEGER NOT NULL DEFAULT 0,
    `deliveryFeeSnapshot` INTEGER NOT NULL DEFAULT 0,
    `extraFeeAmount` INTEGER NOT NULL DEFAULT 0,
    `extraFeeNote` VARCHAR(255) NULL,
    `estimatedSubtotal` INTEGER NOT NULL,
    `estimatedTotal` INTEGER NOT NULL,
    `finalSubtotal` INTEGER NULL,
    `finalTotal` INTEGER NULL,
    `currentQuoteVersion` INTEGER NOT NULL DEFAULT 0,
    `approvedQuoteVersion` INTEGER NULL,
    `bagCount` INTEGER NOT NULL DEFAULT 1,
    `estimatedCompletionAt` DATETIME(3) NULL,
    `handedOverTo` VARCHAR(120) NULL,
    `handedOverAt` DATETIME(3) NULL,
    `trackingTokenHash` CHAR(64) NOT NULL,
    `trackingTokenEnc` TEXT NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `orders_orderNumber_key`(`orderNumber`),
    UNIQUE INDEX `orders_idempotencyKey_key`(`idempotencyKey`),
    UNIQUE INDEX `orders_trackingTokenHash_key`(`trackingTokenHash`),
    INDEX `orders_customerId_createdAt_idx`(`customerId`, `createdAt`),
    INDEX `orders_laundryStatus_createdAt_idx`(`laundryStatus`, `createdAt`),
    INDEX `orders_paymentStatus_createdAt_idx`(`paymentStatus`, `createdAt`),
    INDEX `orders_zoneId_createdAt_idx`(`zoneId`, `createdAt`),
    INDEX `orders_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_items` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `serviceId` VARCHAR(191) NULL,
    `serviceNameSnapshot` VARCHAR(120) NOT NULL,
    `pricingUnitSnapshot` ENUM('KG', 'ITEM') NOT NULL,
    `speedTier` ENUM('REGULAR', 'EXPRESS') NOT NULL DEFAULT 'REGULAR',
    `unitPriceSnapshot` INTEGER NOT NULL,
    `minimumQtySnapshot` DECIMAL(10, 2) NOT NULL,
    `estimatedHoursSnapshot` INTEGER NOT NULL,
    `estimatedQty` DECIMAL(10, 2) NOT NULL,
    `actualQty` DECIMAL(10, 2) NULL,
    `estimatedLineTotal` INTEGER NOT NULL,
    `actualLineTotal` INTEGER NULL,
    `careNote` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `order_items_orderId_idx`(`orderId`),
    INDEX `order_items_serviceId_idx`(`serviceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_quote_versions` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `versionNumber` INTEGER NOT NULL,
    `itemsSnapshotJson` LONGTEXT NOT NULL,
    `subtotalAmount` INTEGER NOT NULL,
    `pickupFee` INTEGER NOT NULL,
    `deliveryFee` INTEGER NOT NULL,
    `extraFee` INTEGER NOT NULL DEFAULT 0,
    `extraFeeNote` VARCHAR(255) NULL,
    `totalAmount` INTEGER NOT NULL,
    `differenceAmount` INTEGER NOT NULL,
    `differenceExplanation` TEXT NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REVISION_REQUESTED', 'SUPERSEDED', 'REJECTED_RETURN') NOT NULL DEFAULT 'PENDING',
    `createdByUserId` VARCHAR(191) NULL,
    `customerResponseNote` TEXT NULL,
    `respondedAt` DATETIME(3) NULL,
    `approvedByRole` VARCHAR(40) NULL,
    `approvedByUserId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `order_quote_versions_orderId_status_idx`(`orderId`, `status`),
    UNIQUE INDEX `order_quote_versions_orderId_versionNumber_key`(`orderId`, `versionNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_trips` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `tripType` ENUM('PICKUP', 'DELIVERY') NOT NULL,
    `status` ENUM('UNSCHEDULED', 'SCHEDULED', 'CONFIRMED', 'IN_TRANSIT', 'COMPLETED', 'FAILED_ATTEMPT', 'CANCELLED') NOT NULL DEFAULT 'UNSCHEDULED',
    `slotId` VARCHAR(191) NULL,
    `scheduledDate` VARCHAR(10) NULL,
    `windowStart` VARCHAR(5) NULL,
    `windowEnd` VARCHAR(5) NULL,
    `zoneNameSnapshot` VARCHAR(120) NULL,
    `addressSnapshot` TEXT NULL,
    `contactNameSnapshot` VARCHAR(120) NULL,
    `contactPhoneSnapshot` VARCHAR(32) NULL,
    `courierName` VARCHAR(120) NULL,
    `recipientName` VARCHAR(120) NULL,
    `completedAt` DATETIME(3) NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `order_trips_scheduledDate_tripType_status_idx`(`scheduledDate`, `tripType`, `status`),
    INDEX `order_trips_slotId_idx`(`slotId`),
    UNIQUE INDEX `order_trips_orderId_tripType_key`(`orderId`, `tripType`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `trip_attempts` (
    `id` VARCHAR(191) NOT NULL,
    `tripId` VARCHAR(191) NOT NULL,
    `attemptNumber` INTEGER NOT NULL,
    `outcome` ENUM('SUCCESS', 'RECIPIENT_NOT_FOUND', 'RESCHEDULED', 'CANCELLED') NOT NULL,
    `courierName` VARCHAR(120) NULL,
    `recipientName` VARCHAR(120) NULL,
    `note` TEXT NULL,
    `attemptedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `recordedByUserId` VARCHAR(191) NULL,

    INDEX `trip_attempts_tripId_attemptNumber_idx`(`tripId`, `attemptNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_status_events` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `fromLaundryStatus` VARCHAR(40) NULL,
    `toLaundryStatus` VARCHAR(40) NOT NULL,
    `fromPaymentStatus` VARCHAR(40) NULL,
    `toPaymentStatus` VARCHAR(40) NULL,
    `publicMessage` VARCHAR(255) NOT NULL,
    `internalNote` TEXT NULL,
    `actorUserId` VARCHAR(191) NULL,
    `actorName` VARCHAR(120) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `order_status_events_orderId_createdAt_idx`(`orderId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_attempts` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `quoteVersion` INTEGER NOT NULL,
    `provider` VARCHAR(40) NOT NULL DEFAULT 'MIDTRANS',
    `environment` ENUM('SANDBOX', 'PRODUCTION') NOT NULL DEFAULT 'SANDBOX',
    `merchantReference` VARCHAR(80) NOT NULL,
    `providerTransactionId` VARCHAR(120) NULL,
    `grossAmount` INTEGER NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'IDR',
    `status` ENUM('INITIATED', 'PENDING', 'PAID', 'DENIED', 'CANCELLED', 'EXPIRED', 'FAILED', 'UNCERTAIN') NOT NULL DEFAULT 'INITIATED',
    `activeLockKey` VARCHAR(64) NULL,
    `snapToken` VARCHAR(255) NULL,
    `redirectUrl` TEXT NULL,
    `paymentType` VARCHAR(60) NULL,
    `fraudStatus` VARCHAR(40) NULL,
    `rawLastResponseJson` LONGTEXT NULL,
    `paidAt` DATETIME(3) NULL,
    `expiresAt` DATETIME(3) NULL,
    `createdByUserId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `payment_attempts_merchantReference_key`(`merchantReference`),
    UNIQUE INDEX `payment_attempts_activeLockKey_key`(`activeLockKey`),
    INDEX `payment_attempts_orderId_createdAt_idx`(`orderId`, `createdAt`),
    INDEX `payment_attempts_status_paidAt_idx`(`status`, `paidAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_provider_events` (
    `id` VARCHAR(191) NOT NULL,
    `paymentAttemptId` VARCHAR(191) NULL,
    `merchantReference` VARCHAR(80) NOT NULL,
    `dedupKey` CHAR(64) NOT NULL,
    `source` VARCHAR(32) NOT NULL,
    `providerStatus` VARCHAR(40) NOT NULL,
    `fraudStatus` VARCHAR(40) NULL,
    `grossAmountRaw` VARCHAR(40) NULL,
    `currency` VARCHAR(10) NULL,
    `verifiedWithProviderApi` BOOLEAN NOT NULL DEFAULT false,
    `processingOutcome` VARCHAR(60) NOT NULL,
    `payloadJson` LONGTEXT NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `payment_provider_events_dedupKey_key`(`dedupKey`),
    INDEX `payment_provider_events_merchantReference_receivedAt_idx`(`merchantReference`, `receivedAt`),
    INDEX `payment_provider_events_paymentAttemptId_idx`(`paymentAttemptId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cash_receipts` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `quoteVersion` INTEGER NOT NULL,
    `billAmount` INTEGER NOT NULL,
    `cashTendered` INTEGER NOT NULL,
    `changeAmount` INTEGER NOT NULL,
    `handoverChannel` VARCHAR(40) NOT NULL,
    `receivedByUserId` VARCHAR(191) NOT NULL,
    `receivedByName` VARCHAR(120) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `note` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `cash_receipts_orderId_key`(`orderId`),
    INDEX `cash_receipts_receivedAt_idx`(`receivedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_corrections` (
    `id` VARCHAR(191) NOT NULL,
    `orderId` VARCHAR(191) NOT NULL,
    `paymentAttemptId` VARCHAR(191) NULL,
    `correctionType` ENUM('REFUND', 'REVERSAL', 'DISCREPANCY', 'MANUAL_ADJUSTMENT') NOT NULL,
    `amount` INTEGER NOT NULL,
    `reason` TEXT NOT NULL,
    `recordedByUserId` VARCHAR(191) NOT NULL,
    `recordedByName` VARCHAR(120) NOT NULL,
    `effectiveAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `payment_corrections_orderId_effectiveAt_idx`(`orderId`, `effectiveAt`),
    INDEX `payment_corrections_effectiveAt_idx`(`effectiveAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `audit_logs` (
    `id` VARCHAR(191) NOT NULL,
    `actorUserId` VARCHAR(191) NULL,
    `actorEmail` VARCHAR(191) NULL,
    `actorRole` VARCHAR(32) NULL,
    `action` VARCHAR(80) NOT NULL,
    `entityType` VARCHAR(60) NOT NULL,
    `entityId` VARCHAR(80) NOT NULL,
    `summary` VARCHAR(255) NOT NULL,
    `diffJson` LONGTEXT NULL,
    `ipAddress` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `audit_logs_entityType_entityId_idx`(`entityType`, `entityId`),
    INDEX `audit_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `session` ADD CONSTRAINT `session_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `account` ADD CONSTRAINT `account_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_addresses` ADD CONSTRAINT `customer_addresses_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `customer_addresses` ADD CONSTRAINT `customer_addresses_zoneId_fkey` FOREIGN KEY (`zoneId`) REFERENCES `service_zones`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `store_operating_hours` ADD CONSTRAINT `store_operating_hours_storeSettingId_fkey` FOREIGN KEY (`storeSettingId`) REFERENCES `store_settings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `store_holidays` ADD CONSTRAINT `store_holidays_storeSettingId_fkey` FOREIGN KEY (`storeSettingId`) REFERENCES `store_settings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `slot_templates` ADD CONSTRAINT `slot_templates_zoneId_fkey` FOREIGN KEY (`zoneId`) REFERENCES `service_zones`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `schedule_slots` ADD CONSTRAINT `schedule_slots_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `slot_templates`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `schedule_slots` ADD CONSTRAINT `schedule_slots_zoneId_fkey` FOREIGN KEY (`zoneId`) REFERENCES `service_zones`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `slot_reservations` ADD CONSTRAINT `slot_reservations_slotId_fkey` FOREIGN KEY (`slotId`) REFERENCES `schedule_slots`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `slot_reservations` ADD CONSTRAINT `slot_reservations_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `slot_reservations` ADD CONSTRAINT `slot_reservations_tripId_fkey` FOREIGN KEY (`tripId`) REFERENCES `order_trips`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_zoneId_fkey` FOREIGN KEY (`zoneId`) REFERENCES `service_zones`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_serviceId_fkey` FOREIGN KEY (`serviceId`) REFERENCES `laundry_services`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_quote_versions` ADD CONSTRAINT `order_quote_versions_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_trips` ADD CONSTRAINT `order_trips_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_trips` ADD CONSTRAINT `order_trips_slotId_fkey` FOREIGN KEY (`slotId`) REFERENCES `schedule_slots`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `trip_attempts` ADD CONSTRAINT `trip_attempts_tripId_fkey` FOREIGN KEY (`tripId`) REFERENCES `order_trips`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_status_events` ADD CONSTRAINT `order_status_events_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_status_events` ADD CONSTRAINT `order_status_events_actorUserId_fkey` FOREIGN KEY (`actorUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_attempts` ADD CONSTRAINT `payment_attempts_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_provider_events` ADD CONSTRAINT `payment_provider_events_paymentAttemptId_fkey` FOREIGN KEY (`paymentAttemptId`) REFERENCES `payment_attempts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_receipts` ADD CONSTRAINT `cash_receipts_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_receipts` ADD CONSTRAINT `cash_receipts_receivedByUserId_fkey` FOREIGN KEY (`receivedByUserId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_corrections` ADD CONSTRAINT `payment_corrections_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_corrections` ADD CONSTRAINT `payment_corrections_paymentAttemptId_fkey` FOREIGN KEY (`paymentAttemptId`) REFERENCES `payment_attempts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_corrections` ADD CONSTRAINT `payment_corrections_recordedByUserId_fkey` FOREIGN KEY (`recordedByUserId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actorUserId_fkey` FOREIGN KEY (`actorUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
