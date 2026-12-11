/**
 * A filter value from the URL, checked against the allowed options. Anything unknown (a typo, an
 * old link) falls back to the first option instead of being sent to the API.
 */
export function pickOption<Value extends string>(
  options: readonly { value: Value }[],
  value: string | null,
): Value {
  return options.find((option) => option.value === value)?.value ?? options[0]!.value;
}
