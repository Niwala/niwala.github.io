// Builds products.json from the images and optional .txt files found in /products/<category>/
// Meta file format (same base name as the image):
//   name=Ceramic bowl
//   price=24.50
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, basename } from 'node:path';

const PRODUCTS_DIR = 'products';
const OUTPUT_FILE = 'products.json';
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);

function readMeta(metaPath) {
  const meta = {};
  if (!existsSync(metaPath)) return meta;
  for (const line of readFileSync(metaPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(\w+)\s*[=:]\s*(.*?)\s*$/);
    if (match) meta[match[1].toLowerCase()] = match[2];
  }
  return meta;
}

function parsePrice(rawPrice) {
  if (!rawPrice) return null;
  const value = parseFloat(rawPrice.replace(',', '.'));
  return Number.isNaN(value) ? null : value;
}

const catalog = {};
const categories = readdirSync(PRODUCTS_DIR, { withFileTypes: true }).filter((entry) => entry.isDirectory());

for (const category of categories) {
  const folder = join(PRODUCTS_DIR, category.name);
  const images = readdirSync(folder)
    .filter((file) => IMAGE_EXTENSIONS.has(extname(file).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  catalog[category.name] = images.map((file) => {
    const baseName = basename(file, extname(file));
    const meta = readMeta(join(folder, `${baseName}.txt`));
    return {
      image: `${PRODUCTS_DIR}/${category.name}/${file}`,
      name: meta.name || baseName,
      price: parsePrice(meta.price)
    };
  });
}

writeFileSync(OUTPUT_FILE, JSON.stringify(catalog, null, 2) + '\n');
console.log(`Wrote ${OUTPUT_FILE}`);
