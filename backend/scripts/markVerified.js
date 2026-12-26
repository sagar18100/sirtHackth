import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Scheme } from '../src/models/Scheme.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const slug = process.argv[2];

async function run() {
  if (!slug) {
    console.error('Usage: node scripts/markVerified.js <scheme-slug>');
    process.exit(1);
  }

  await connectDB();
  const updated = await Scheme.findOneAndUpdate(
    { slug },
    { $set: { verified: true, lastVerified: new Date() } },
    { new: true }
  ).lean();

  if (!updated) {
    console.error(`Scheme "${slug}" not found in MongoDB.`);
    await disconnectDB();
    process.exit(1);
  }

  console.log('Marked scheme as verified:', {
    slug: updated.slug,
    verified: updated.verified,
    lastVerified: updated.lastVerified,
  });

  await disconnectDB();
}

run().catch(async (err) => {
  console.error('Failed to mark scheme verified:', err.message);
  await disconnectDB();
  process.exit(1);
});
