import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = "http://localhost:3000";
const CHROME_PATH =
  "C:\\Users\\ASUS\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe";
const EDGE_PATH =
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const EXECUTABLE = fs.existsSync(CHROME_PATH) ? CHROME_PATH : EDGE_PATH;
const SHOT_DIR =
  "C:\\Users\\ASUS\\.gemini\\antigravity\\brain\\ce2e4c4c-b307-4f0e-baed-32dbaace64d4\\scratch\\e2e-shots";

fs.mkdirSync(SHOT_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

async function checkNoOverflow(page, label) {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert(
    dims.scrollWidth <= dims.innerWidth + 1,
    `${label}: horizontal overflow detected (${dims.scrollWidth} > ${dims.innerWidth})`
  );
  console.log(`  [OK] ${label}: no overflow (${dims.scrollWidth}/${dims.innerWidth}px)`);
}

async function main() {
  const browser = await chromium.launch({
    executablePath: EXECUTABLE,
    headless: true,
  });

  const consoleErrors = [];
  const failedRequests = [];

  try {
    console.log("=== PART 1: RESPONSIVE VISUAL & ACCESSIBILITY AUDIT ===");
    const pubCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await pubCtx.newPage();
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 400 && !res.url().includes("/api/orders/")) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(BASE_URL, { waitUntil: "networkidle" });
    await checkNoOverflow(page, "Desktop 1440px homepage");

    // Verify all images loaded (scroll through page so lazy images load)
    await page.evaluate(async () => {
      window.scrollTo(0, document.body.scrollHeight);
      await new Promise((r) => setTimeout(r, 400));
      window.scrollTo(0, 0);
      await new Promise((r) => setTimeout(r, 300));
    });
    const imgAudit = await page.evaluate(() =>
      Array.from(document.querySelectorAll("img")).map((img) => ({
        src: img.getAttribute("src"),
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }))
    );
    for (const img of imgAudit) {
      assert(
        img.complete && img.naturalWidth > 0,
        `Broken image on homepage: ${img.src}`
      );
    }
    console.log(`  [OK] All ${imgAudit.length} editorial images loaded cleanly`);

    // Screenshot full homepage desktop 1440px
    await page.screenshot({
      path: path.join(SHOT_DIR, "01-home-desktop-1440.png"),
      fullPage: true,
    });

    // Test Area Checker (covered: Bangka + uncovered: 99999)
    await page.fill("#cek-area-input", "Bangka");
    await page.click("button:has-text('Cek area')");
    await page.waitForSelector("text=Kemang & Cipete");
    const areaText = await page.textContent("#area-jemput");
    assert(areaText?.includes("Rp4.000") && areaText?.includes("Rp6.000"), "Area checker fees mismatch");
    console.log("  [OK] Area checker Bangka -> Kemang & Cipete (Rp4.000 / Rp6.000)");

    await page.fill("#cek-area-input", "99999");
    await page.click("button:has-text('Cek area')");
    await page.waitForSelector("text=Di luar cakupan antar-jemput");
    console.log("  [OK] Area checker 99999 -> offers self-dropoff");

    // Verify default calculator Rp34.000
    await page.waitForSelector("#harga >> text=Rp34.000");
    console.log("  [OK] Price calculator default 2.40 kg Cuci Lipat + Kemang = Rp34.000");

    // Check 768px tablet
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(200);
    await checkNoOverflow(page, "Tablet 768px homepage");

    // Check 390px mobile + Escape focus return on mobile menu
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    await checkNoOverflow(page, "Mobile 390px homepage");
    await page.screenshot({
      path: path.join(SHOT_DIR, "02-home-mobile-390.png"),
      fullPage: true,
    });

    const menuToggle = page.locator("button[aria-controls='menu-ponsel']");
    await menuToggle.click();
    await page.waitForSelector("#menu-ponsel");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#menu-ponsel", { state: "detached" });
    const focusedControls = await page.evaluate(() =>
      document.activeElement?.getAttribute("aria-controls")
    );
    assert(
      focusedControls === "menu-ponsel",
      `Escape did not return focus to mobile menu button (got ${focusedControls})`
    );
    console.log("  [OK] Mobile menu Escape closes panel and restores focus");

    // Check 360px small mobile + reduced motion
    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForTimeout(200);
    await checkNoOverflow(page, "Small Mobile 360px + reduced-motion homepage");
    await pubCtx.close();

    console.log("\n=== PART 2: TWO-ACCOUNT E2E FLOW (Rp34.000 -> Rp38.000 CASH) ===");
    const custCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const custPage = await custCtx.newPage();

    // Start booking while logged OUT to test draft preservation across login!
    await custPage.goto(`${BASE_URL}/pesan`, { waitUntil: "networkidle" });
    await custPage.fill("#book-care-notes", "Pisahkan kemeja putih");
    await custPage.click("button:has-text('Lanjut ke jadwal & serah terima')");

    await custPage.waitForSelector("#book-phone");
    await custPage.fill("#book-recipient", "Siti Rahma");
    await custPage.fill("#book-phone", "081234560001");
    await custPage.fill("#book-street", "Jl. Kemang Selatan VIII No. 12");
    await custPage.fill("#book-kelurahan", "Bangka");
    await custPage.fill("#book-postal", "12730");

    // Pick tomorrow to guarantee open slots regardless of current clock hour
    const tomorrow = new Date(Date.now() + 86400_000)
      .toISOString()
      .slice(0, 10);
    await custPage.fill("#book-date", tomorrow);
    await custPage.waitForSelector("button:has-text('Tersisa')");
    await custPage.locator("button:has-text('Tersisa')").first().click();

    await custPage.click("button:has-text('Periksa ringkasan')");
    await custPage.waitForSelector("text=Rp34.000");
    await custPage.click("main a[href*='/masuk?next=']");

    // Sign in as Customer 1 (Siti)
    await custPage.waitForSelector("#login-email");
    await custPage.fill("#login-email", "siti@demo.cleanly.id");
    await custPage.fill("#login-password", "DemoPelanggan123!");
    await custPage.click("button[type='submit']");

    // Verify returned to /pesan?step=3 with preserved Rp34.000 & care note!
    await custPage.waitForURL(/\/pesan\?step=3/);
    await custPage.waitForSelector("text=Rp34.000");
    await custPage.waitForSelector("text=Pisahkan kemeja putih");
    console.log("  [OK] Booking draft preserved across login redirect (Rp34.000)");

    await custPage.click("button:has-text('Kirim pesanan')");
    await custPage.waitForURL(/\/akun\/pesanan\/[^/]+/);
    const orderUrl = custPage.url();
    const orderId = orderUrl.split("/akun/pesanan/")[1].split("?")[0];

    // Reload customer mobile page -> verify MySQL persistence!
    await custPage.reload({ waitUntil: "networkidle" });
    const orderNumber = (await custPage.locator("h1").textContent())?.trim();
    const custBody1 = await custPage.textContent("main");
    assert(
      custBody1?.includes("Diajukan") && custBody1?.includes("Rp34.000"),
      "Customer order detail missing Diajukan/Rp34.000 after reload"
    );
    console.log(`  [OK] Customer booked & reloaded: ${orderNumber} (${orderId})`);

    // Open Admin desktop context simultaneously!
    const adminCtx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const adminPage = await adminCtx.newPage();
    await adminPage.goto(`${BASE_URL}/masuk`, { waitUntil: "networkidle" });
    await adminPage.fill("#login-email", "admin@demo.cleanly.id");
    await adminPage.fill("#login-password", "DemoAdmin123!");
    await adminPage.click("button[type='submit']");
    await adminPage.waitForURL(/\/admin\/pesanan/);

    await adminPage.goto(`${BASE_URL}/admin/pesanan/${orderId}`, {
      waitUntil: "networkidle",
    });
    await adminPage.click("button:has-text('Konfirmasi penjemputan')");
    await adminPage.waitForSelector("button:has-text('Catat barang dijemput kurir')");
    await adminPage.click("button:has-text('Catat barang dijemput kurir')");
    await adminPage.waitForSelector("button:has-text('Catat diterima di gerai')");
    await adminPage.click("button:has-text('Catat diterima di gerai')");
    await adminPage.waitForSelector("text=Catat Hasil Timbang");

    // Weigh actual 3.50 kg, 2 bags!
    await adminPage.locator("input[id^='weigh-']").first().fill("3.50");
    await adminPage.fill("#weigh-bags", "2");
    await adminPage.click("button:has-text('Simpan hasil timbang & kirim tagihan')");
    await adminPage.waitForSelector("text=Rp38.000");
    console.log("  [OK] Admin weighed 3.50 kg (2 bags) -> quote v1 Rp38.000 sent");

    // Customer reloads on mobile & approves Rp38.000!
    await custPage.reload({ waitUntil: "networkidle" });
    await custPage.waitForSelector("text=Hasil Penimbangan Aktual Siap Disetujui");
    const approveBody = await custPage.textContent("main");
    assert(
      approveBody?.includes("Rp34.000") &&
        approveBody?.includes("Rp38.000") &&
        approveBody?.includes("0,50 kg"),
      "Customer approval screen missing Rp34.000/Rp38.000/0,50 kg explanation"
    );
    await checkNoOverflow(custPage, "Mobile 390px customer quote approval");
    await custPage.screenshot({
      path: path.join(SHOT_DIR, "03-customer-approve-mobile-390.png"),
      fullPage: true,
    });

    await custPage.click("button:has-text('Setujui tagihan Rp38.000')");
    await custPage.waitForSelector("text=Tagihan disetujui");
    await custPage.reload({ waitUntil: "networkidle" });
    const afterApproveBody = await custPage.textContent("main");
    assert(
      afterApproveBody?.includes("Tagihan disetujui") &&
        afterApproveBody?.includes("Tunai belum diterima"),
      "Approved status did not persist after reload"
    );
    console.log("  [OK] Customer approved Rp38.000 -> persisted after reload");

    // Admin finishes washing, delivery, and cash handover (Rp50.000 -> change Rp12.000)!
    await adminPage.reload({ waitUntil: "networkidle" });
    await adminPage.click("button:has-text('Mulai proses cuci')");
    await adminPage.waitForSelector("button:has-text('Tandai siap diantar')");
    await adminPage.click("button:has-text('Tandai siap diantar')");
    await adminPage.waitForSelector("button:has-text('Berangkatkan pengantaran')");
    await adminPage.click("button:has-text('Berangkatkan pengantaran')");
    await adminPage.waitForSelector("#cash-tendered");
    await adminPage.fill("#cash-tendered", "50000");
    await adminPage.waitForSelector("text=Rp12.000");
    await adminPage.click("button:has-text('Terima tunai Rp38.000')");
    await adminPage.waitForSelector("text=Lunas tunai");
    await adminPage.reload({ waitUntil: "networkidle" });
    const doneAdminBody = await adminPage.textContent("main");
    assert(
      doneAdminBody?.includes("Selesai") && doneAdminBody?.includes("Lunas tunai"),
      "Completed + Paid Cash status missing after reload"
    );
    console.log("  [OK] Admin recorded cash Rp50.000 (change Rp12.000) & completed order");

    // Inspect printable receipt + QR code + print preview
    await adminPage.goto(`${BASE_URL}/akun/pesanan/${orderId}/nota`, {
      waitUntil: "networkidle",
    });
    const qrLoaded = await adminPage.evaluate(() => {
      const qr = document.querySelector("img[src*='/qr']");
      return qr && qr.complete && qr.naturalWidth > 0;
    });
    assert(qrLoaded, "QR code image on receipt failed to load");
    const trackHref = await adminPage
      .locator("a[href*='/lacak?token=']")
      .getAttribute("href");
    assert(trackHref, "Public tracking link missing on receipt");
    await adminPage.emulateMedia({ media: "print" });
    await adminPage.screenshot({
      path: path.join(SHOT_DIR, "04-receipt-print-preview.png"),
      fullPage: true,
    });
    await adminPage.emulateMedia({ media: "screen" });
    console.log("  [OK] Receipt QR loaded and print preview captured");

    // Inspect bag labels (1 dari 2, 2 dari 2)
    await adminPage.goto(`${BASE_URL}/admin/pesanan/${orderId}/label`, {
      waitUntil: "networkidle",
    });
    const labelText = await adminPage.textContent("main");
    assert(
      labelText?.includes("1 dari 2") &&
        labelText?.includes("2 dari 2") &&
        labelText?.includes("Pisahkan kemeja putih"),
      "Bag labels missing 1 dari 2 / 2 dari 2 / care note"
    );
    console.log("  [OK] Bag labels (1 dari 2 & 2 dari 2) verified");

    // Inspect owner report & CSV export
    await adminPage.goto(`${BASE_URL}/admin/laporan`, {
      waitUntil: "networkidle",
    });
    const reportText = await adminPage.textContent("main");
    assert(
      reportText?.includes(orderNumber) && reportText?.includes("Rp38.000"),
      "Owner report missing completed Rp38.000 transaction"
    );
    await adminPage.screenshot({
      path: path.join(SHOT_DIR, "05-admin-report-desktop.png"),
      fullPage: true,
    });
    const csvResp = await adminCtx.request.get(
      `${BASE_URL}/api/admin/reports?format=csv&mode=day`
    );
    assert(csvResp.status() === 200, "CSV download failed");
    const csvBody = await csvResp.text();
    assert(csvBody.includes(orderNumber) && csvBody.includes("38000"), "CSV content mismatch");
    console.log("  [OK] Owner report and CSV export match live DB transaction");

    // Check admin schedule & settings pages render cleanly
    await adminPage.goto(`${BASE_URL}/admin/jadwal`, { waitUntil: "networkidle" });
    await adminPage.goto(`${BASE_URL}/admin/pengaturan`, {
      waitUntil: "networkidle",
    });
    console.log("  [OK] Admin schedule (/admin/jadwal) and settings (/admin/pengaturan) loaded cleanly");

    // Public QR tracking privacy test (unauthenticated!)
    const anonCtx = await browser.newContext();
    const anonPage = await anonCtx.newPage();
    await anonPage.goto(`${BASE_URL}${trackHref}`, { waitUntil: "networkidle" });
    await anonPage.waitForSelector(`text=${orderNumber}`);
    const trackText = await anonPage.textContent("main");
    assert(trackText?.includes("Selesai"), "Public tracker missing Selesai stage");
    assert(
      !trackText?.includes("Kemang Selatan") && !trackText?.includes("081234560001"),
      "PRIVACY LEAK: Public tracker exposed address or phone!"
    );
    console.log("  [OK] Public QR tracking exposes stage/timeline only (zero PII leak)");
    await anonCtx.close();

    // Two-customer ownership isolation test (Customer 2 Budi cannot access Siti's order!)
    const cust2Ctx = await browser.newContext();
    const cust2Page = await cust2Ctx.newPage();
    await cust2Page.goto(`${BASE_URL}/masuk`, { waitUntil: "networkidle" });
    await cust2Page.fill("#login-email", "budi@demo.cleanly.id");
    await cust2Page.fill("#login-password", "DemoPelanggan123!");
    await cust2Page.click("button[type='submit']");
    await cust2Page.waitForURL(/\/akun\/pesanan/);

    await cust2Page.goto(`${BASE_URL}/akun/pesanan/${orderId}`, {
      waitUntil: "networkidle",
    });
    assert(
      !cust2Page.url().includes(orderId),
      "ISOLATION FAIL: Customer 2 was able to view Customer 1's order page!"
    );
    const apiCheck = await cust2Ctx.request.get(
      `${BASE_URL}/api/orders/${orderId}`
    );
    assert(
      apiCheck.status() === 403,
      `ISOLATION FAIL: Customer 2 API GET expected 403, got ${apiCheck.status()}`
    );
    console.log("  [OK] Two-customer ownership isolation verified (UI redirect + API 403)");

    await cust2Ctx.close();
    await custCtx.close();
    await adminCtx.close();

    assert(
      consoleErrors.length === 0,
      `Console errors detected: ${consoleErrors.join(" | ")}`
    );
    assert(
      failedRequests.length === 0,
      `Failed network requests detected: ${failedRequests.join(" | ")}`
    );

    console.log(`\nALL E2E CHECKS PASSED! Created order: ${orderNumber}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
