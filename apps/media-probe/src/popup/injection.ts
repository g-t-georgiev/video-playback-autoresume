/** Keys of the spec's `InjectionResult`; Chromium drops `result` when it's `undefined`. */
const INJECTION_KEYS = ["result", "frameId", "documentId"];

/**
 * The result of one injection: an `InjectionResult` (`{ result, frameId }`) per
 * the spec, but Safari has been reported to return the value itself. No value
 * the probe returns has these keys, so the two can't be confused.
 */
export function injectionResult<R>(injection: unknown): R | undefined {
  if (
    injection !== null &&
    typeof injection === "object" &&
    INJECTION_KEYS.some((key) => key in injection)
  ) {
    return (injection as { result?: R }).result;
  }
  return injection as R | undefined;
}
