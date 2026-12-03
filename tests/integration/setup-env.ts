import "dotenv/config";

// Force integration tests to ALWAYS connect to cleanly_test before PrismaClient initializes!
const testDbUrl = process.env.TEST_DATABASE_URL;
if (!testDbUrl) {
  throw new Error(
    "Set TEST_DATABASE_URL di file .env (arah ke database cleanly_test) sebelum menjalankan test:integration."
  );
}
process.env.DATABASE_URL = testDbUrl;
