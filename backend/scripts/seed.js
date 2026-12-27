import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Scheme } from '../src/models/Scheme.js';
import { SchemeSeedListSchema } from '../src/validation/schemeSchema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(backendRoot, '.env') });

const SEED_FILES = ['students.json', 'farmers.json', 'women.json', 'pwd.json'];

async function runSeed() {
  const allSchemes = [];

  for (const fileName of SEED_FILES) {
    const filePath = path.join(backendRoot, 'seeds', fileName);
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsedJson = JSON.parse(raw);
    const validated = SchemeSeedListSchema.parse(parsedJson);
    allSchemes.push(...validated);
  }

  await connectDB();

  let upsertedCount = 0;
  const activeSlugs = allSchemes.map((s) => s.slug);
  await Scheme.deleteMany({ slug: { $nin: activeSlugs } });

  for (const item of allSchemes) {
    // Enforce safety rule: records start unverified until manually reviewed
    const doc = {
      ...item,
      verified: false,
      lastVerified: null,
    };

    await Scheme.findOneAndUpdate(
      { slug: doc.slug },
      { $set: doc },
      { upsert: true, new: true, runValidators: true }
    );
    upsertedCount += 1;
  }

  const countsByCategory = await Scheme.aggregate([
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  const sample = await Scheme.findOne({ slug: 'nmmss-scholarship' }).lean();

  console.log(`Seeded ${upsertedCount} schemes into MongoDB.`);
  console.log('Category counts:', countsByCategory);
  console.log('Sample record:', {
    slug: sample?.slug,
    name: sample?.name,
    category: sample?.category,
    officialUrl: sample?.officialUrl,
    rulesCount: sample?.rules?.length,
    startDate: sample?.startDate,
    lastDate: sample?.lastDate,
    verified: sample?.verified,
    lastVerified: sample?.lastVerified,
  });

  await disconnectDB();
}

runSeed().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await disconnectDB();
  process.exit(1);
});
