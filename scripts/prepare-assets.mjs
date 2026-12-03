import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC_DIR =
  "C:/Users/ASUS/.gemini/antigravity/brain/ce2e4c4c-b307-4f0e-baed-32dbaace64d4";
const OUT_DIR = path.resolve(process.cwd(), "public/images");

fs.mkdirSync(OUT_DIR, { recursive: true });

// Flood-fill near-white background removal from image edges for crisp transparent cutouts
async function removeWhiteBg(inputPath, outputPath, opts = {}) {
  const {
    maxWidth = 1000,
    whiteThreshold = 242,
    featherRange = 22,
    cropPadding = 8,
  } = opts;

  const { data, info } = await sharp(inputPath)
    .resize({ width: maxWidth, withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const visited = new Uint8Array(width * height);
  const bgMask = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const isNearWhite = (idx) => {
    const o = idx * channels;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    // High brightness and low saturation
    return minC >= whiteThreshold - featherRange && maxC - minC <= 24;
  };

  // Seed flood fill from all 4 edges
  const trySeed = (x, y) => {
    const idx = y * width + x;
    if (!visited[idx] && isNearWhite(idx)) {
      visited[idx] = 1;
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x + 1 < width ? idx + 1 : -1,
      y > 0 ? idx - width : -1,
      y + 1 < height ? idx + width : -1,
    ];

    for (const n of neighbors) {
      if (n >= 0 && !visited[n] && isNearWhite(n)) {
        visited[n] = 1;
        bgMask[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  // Apply alpha: full transparent for pure bg, smooth feather for transition pixels
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  for (let i = 0; i < width * height; i++) {
    const o = i * channels;
    if (bgMask[i]) {
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      const lum = (r + g + b) / 3;
      if (lum >= whiteThreshold) {
        data[o + 3] = 0;
      } else {
        const t = Math.max(
          0,
          Math.min(1, (whiteThreshold - lum) / featherRange)
        );
        data[o + 3] = Math.round(t * 180);
      }
    }
    if (data[o + 3] > 20) {
      const x = i % width;
      const y = (i - x) / width;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }

  const left = Math.max(0, minX - cropPadding);
  const top = Math.max(0, minY - cropPadding);
  const cropW = Math.min(width - left, maxX - minX + 1 + cropPadding * 2);
  const cropH = Math.min(height - top, maxY - minY + 1 + cropPadding * 2);

  await sharp(data, { raw: { width, height, channels } })
    .extract({ left, top, width: cropW, height: cropH })
    .webp({ quality: 92, alphaQuality: 95 })
    .toFile(outputPath);

  console.log(`Cutout saved: ${outputPath} (${cropW}x${cropH})`);
}

// Flood-fill warm beige background of hero/care studio shots so they match exact --beige (#F5EFEB)
async function harmonizeBeigeBg(inputPath, outputPath, opts = {}) {
  const { maxWidth = 900, tolerance = 28 } = opts;
  const targetR = 0xf5;
  const targetG = 0xef;
  const targetB = 0xeb;

  const { data, info } = await sharp(inputPath)
    .resize({ width: maxWidth, withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  // Sample average corner background color
  const corners = [
    0,
    (width - 1) * channels,
    (height - 1) * width * channels,
    ((height - 1) * width + (width - 1)) * channels,
  ];
  let refR = 0;
  let refG = 0;
  let refB = 0;
  for (const c of corners) {
    refR += data[c];
    refG += data[c + 1];
    refB += data[c + 2];
  }
  refR /= 4;
  refG /= 4;
  refB /= 4;

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const distFromRef = (idx) => {
    const o = idx * channels;
    const dr = data[o] - refR;
    const dg = data[o + 1] - refG;
    const db = data[o + 2] - refB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const trySeed = (x, y) => {
    const idx = y * width + x;
    if (!visited[idx] && distFromRef(idx) <= tolerance) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const o = idx * channels;
    const d = distFromRef(idx);
    // Blend towards exact #F5EFEB based on distance
    const alpha = Math.max(0, Math.min(1, 1 - d / tolerance));
    const blend = alpha * alpha;
    data[o] = Math.round(data[o] * (1 - blend) + targetR * blend);
    data[o + 1] = Math.round(data[o + 1] * (1 - blend) + targetG * blend);
    data[o + 2] = Math.round(data[o + 2] * (1 - blend) + targetB * blend);

    const x = idx % width;
    const y = (idx - x) / width;
    const neighbors = [
      x > 0 ? idx - 1 : -1,
      x + 1 < width ? idx + 1 : -1,
      y > 0 ? idx - width : -1,
      y + 1 < height ? idx + width : -1,
    ];
    for (const n of neighbors) {
      if (n >= 0 && !visited[n] && distFromRef(n) <= tolerance) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  await sharp(data, { raw: { width, height, channels } })
    .webp({ quality: 90 })
    .toFile(outputPath);

  console.log(`Beige harmonized saved: ${outputPath} (${width}x${height})`);
}

async function main() {
  await harmonizeBeigeBg(
    path.join(SRC_DIR, "washing_machine_open_door_hero_1795493649161.jpg"),
    path.join(OUT_DIR, "hero-machine-1.webp"),
    { maxWidth: 800, tolerance: 30 }
  );
  await harmonizeBeigeBg(
    path.join(SRC_DIR, "porthole_door_open_linen_v2_1795493681874.jpg"),
    path.join(OUT_DIR, "hero-machine-2.webp"),
    { maxWidth: 800, tolerance: 30 }
  );
  await harmonizeBeigeBg(
    path.join(SRC_DIR, "cleanly_closed_porthole_1795493655696.jpg"),
    path.join(OUT_DIR, "hero-machine-3.webp"),
    { maxWidth: 800, tolerance: 30 }
  );
  await removeWhiteBg(
    path.join(SRC_DIR, "folded_towel_stack_studio_pure_white_1795493679940.jpg"),
    path.join(OUT_DIR, "towels-stack.webp"),
    { maxWidth: 720, whiteThreshold: 244, featherRange: 18 }
  );
  await removeWhiteBg(
    path.join(SRC_DIR, "minimalist_garment_rack_snow_white_1795493683323.jpg"),
    path.join(OUT_DIR, "clothes-rack.webp"),
    { maxWidth: 960, whiteThreshold: 222, featherRange: 26, cropPadding: 4 }
  );
  await harmonizeBeigeBg(
    path.join(SRC_DIR, "fabric_care_folding_shirt_iron_v2_1795493685395.jpg"),
    path.join(OUT_DIR, "care-shirt-iron.webp"),
    { maxWidth: 1100, tolerance: 24 }
  );
  await removeWhiteBg(
    path.join(SRC_DIR, "cleanly_laundry_basket_hero_purewhite_1795493686311.jpg"),
    path.join(OUT_DIR, "laundry-basket.webp"),
    { maxWidth: 720, whiteThreshold: 244, featherRange: 18 }
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
