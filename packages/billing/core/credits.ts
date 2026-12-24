const MICROS_PER_USD = 1_000_000;
/** The part of a number that a sum of decimal prices can be wrong by. Far more than such an error, far less than a cost. */
const ROUNDING_ERROR = 1e-12;

function requireAmount(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be 0 or more, not ${value}.`);
}

/** Above it, a number can no longer hold every whole amount. */
function requireSafe(value: number): number {
  if (!Number.isSafeInteger(value)) throw new RangeError("The amount is too large.");
  return value;
}

/** US dollars as whole micros, rounded up. A rounding error of the calculation adds nothing. */
export function microsFromUsd(usd: number): number {
  requireAmount(usd, "The cost");
  const micros = usd * MICROS_PER_USD;
  const nearest = Math.round(micros);
  return requireSafe(Math.abs(micros - nearest) <= micros * ROUNDING_ERROR ? nearest : Math.ceil(micros));
}

/** Rounded up. 0 only for a cost of 0. Throws RangeError for a negative or endless number, or a rate that is not above 0. */
export function creditsForCost(costMicros: number, microsPerCredit: number): number {
  requireAmount(costMicros, "The cost");
  requireAmount(microsPerCredit, "The price of a credit");
  if (microsPerCredit === 0) throw new RangeError("The price of a credit must be above 0.");
  return requireSafe(Math.ceil(costMicros / microsPerCredit));
}
