/**
 * @requirement REQ-135 - Express Create Order saves the Pickup time (#1072)
 *
 * The order model requires `pickupDetails.preferredPickupTime` as a Date.
 * The express action used to write `pickupTime`, so every Pickup order was
 * rejected by the model. This builds the right shape and rejects a time
 * that cannot be read as a date.
 */
export type ExpressPickupDetails = { preferredPickupTime: Date };

export function buildExpressPickupDetails(
  pickupTime: string | undefined
): { ok: true; details: ExpressPickupDetails } | { ok: false; error: string } {
  const raw = (pickupTime ?? '').trim();
  if (!raw) {
    return { ok: false, error: 'Pickup time is required for pickup orders' };
  }
  const when = new Date(raw);
  if (Number.isNaN(when.getTime())) {
    return { ok: false, error: 'Pickup time is not a valid date and time' };
  }
  return { ok: true, details: { preferredPickupTime: when } };
}
