/**
 * @requirement REQ-133 — backfill missing show and happy hour prices (AC4, #1119)
 *
 * Older menu items have no stored `showPrice` or `happyHourPrice`, which makes
 * any full save of the item fail. This lists them and, only with `--apply`,
 * sets each missing price to the item's own price. DRY RUN BY DEFAULT: with no
 * flag it changes nothing. Idempotent: a second run finds nothing to do.
 *
 * Run with: npx tsx scripts/backfill-menu-show-prices.ts [--apply]
 * (uses MONGODB_URI and MONGODB_DB_NAME from the environment or .env.local)
 */
import { config } from 'dotenv';
config({ path: '.env.local' });

import { connectDB } from '../lib/mongodb';
import MenuItemModel from '../models/menu-item-model';
import { priceDefaults, missingPriceFields } from '../lib/menu-price-defaults';

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  await connectDB();

  const items = await MenuItemModel.find({
    $or: [
      { showPrice: { $exists: false } },
      { showPrice: null },
      { happyHourPrice: { $exists: false } },
      { happyHourPrice: null },
    ],
  })
    .select('name price showPrice happyHourPrice')
    .lean();

  let changed = 0;
  for (const item of items) {
    const fields = missingPriceFields(item);
    if (fields.length === 0) continue;
    const set = priceDefaults(item);
    console.log(
      `${apply ? 'SET ' : 'WOULD SET'}  ${item.name}  price ₦${item.price}  missing: ${fields.join(', ')}`
    );
    if (apply) {
      // updateOne: sets only the missing fields and skips full validation.
      await MenuItemModel.updateOne({ _id: item._id }, { $set: set });
    }
    changed += 1;
  }

  console.log(
    changed === 0
      ? 'No menu items are missing a show or happy hour price.'
      : apply
        ? `\nUpdated ${changed} item(s).`
        : `\n${changed} item(s) would be updated. Nothing was changed (run with --apply to write).`
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
