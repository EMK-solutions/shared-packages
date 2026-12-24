interface Answer {
  data: unknown;
  error: { code?: string; message: string } | null;
}

/** Fits `BillingClient`. */
export interface FakeClient {
  rpc(name: string, args: Record<string, unknown>): Promise<Answer>;
  /** The name and the arguments of each call. */
  calls: [string, Record<string, unknown>][];
}

/** Gives these answers, one for each call. An `Error` is thrown. A call without an answer gets the error code TEST. */
export function fakeClient(...answers: (Partial<Answer> | Error)[]): FakeClient {
  const calls: FakeClient["calls"] = [];
  return {
    calls,
    async rpc(name, args): Promise<Answer> {
      const answer = answers[calls.length] ?? { error: { code: "TEST", message: "One call too many." } };
      calls.push([name, args]);
      if (answer instanceof Error) throw answer;
      return { data: null, error: null, ...answer };
    },
  };
}

/** Answers that are no success, and the code that a caller gets. */
export const FAILURES: [string, Partial<Answer> | Error, string | null][] = [
  ["an error with a code", { error: { code: "55000", message: "No defaults" } }, "55000"],
  ["an error of the API", { error: { code: "PGRST202", message: "No function" } }, "PGRST202"],
  ["an error without a code", { error: { message: "Bad gateway" } }, null],
  ["an error with an empty code", { error: { code: "", message: "TypeError: fetch failed" } }, null],
  ["an error beside data", { data: 5, error: { code: "57014", message: "Timeout" } }, "57014"],
  ["a rejected promise", new Error("Network"), null],
];
