-- AlterTable
ALTER TABLE `order_quote_versions` ADD COLUMN `weighingPhotoUrl` VARCHAR(500) NULL;

-- AlterTable
ALTER TABLE `orders` ADD COLUMN `weighingPhotoUrl` VARCHAR(500) NULL;
