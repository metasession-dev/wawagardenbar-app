/**
 * @requirement REQ-131 — retention run for the e2e specs (AC2)
 *
 * Executed by `runRetentionPurge` in `whatsapp-compliance-seed.ts` through
 * `tsx` (the Playwright loader cannot import the app's service code), against
 * the database named in MONGODB_URI / MONGODB_DB_NAME. Prints one JSON line.
 */
import { MessagingRetentionService } from '../../services/messaging-retention-service';

async function main(): Promise<void> {
  const result = await MessagingRetentionService.purgeExpiredContent(
    new Date()
  );
  console.log(
    JSON.stringify({
      incomingMessages: result.incomingMessages,
      notificationLogs: result.notificationLogs,
    })
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
