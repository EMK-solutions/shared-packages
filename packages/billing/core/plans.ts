/** A monthly plan of the app. The app holds the list, and this package only reads it. */
export interface Plan {
  /** The name in the database, for example "starter". Never change it while somebody has the plan. */
  key: string;
  /** The id of the product at the payment service, chosen by the app. A subscription finds its plan through it. */
  productId: string;
  /** Finds the current price of the product. After a price change it moves to the new price. */
  lookupKey: string;
  /** A month, in the smallest unit of the currency: 900 is 9.00 US dollars. */
  amount: number;
  /** Three small letters, for example "usd". */
  currency: string;
  /** The prepaid credits of each paid month. 0 for a plan without credits. */
  credits: number;
}

const MAX_CREDITS = 1_000_000_000_000;

function requireUnique(plans: readonly Plan[], field: "key" | "productId" | "lookupKey"): void {
  const values = plans.map((plan) => plan[field]);
  if (values.some((value) => value.trim() === "")) throw new RangeError(`Every plan needs the field ${field}.`);
  if (new Set(values).size !== values.length) throw new RangeError(`Two plans have the same ${field}.`);
}

/** Throws RangeError for a list that cannot work. Returns the list, so an app checks it where it defines it. */
export function checkPlans<T extends Plan>(plans: readonly T[]): readonly T[] {
  requireUnique(plans, "key");
  requireUnique(plans, "productId");
  requireUnique(plans, "lookupKey");
  for (const { key, amount, currency, credits } of plans) {
    if (!Number.isSafeInteger(amount) || amount < 1) throw new RangeError(`The amount of ${key} must be a whole number above 0.`);
    if (!Number.isSafeInteger(credits) || credits < 0 || credits > MAX_CREDITS) {
      throw new RangeError(`The credits of ${key} must be a whole number from 0 to ${MAX_CREDITS}.`);
    }
    if (!/^[a-z]{3}$/.test(currency)) throw new RangeError(`The currency of ${key} must be three small letters.`);
  }
  return plans;
}
