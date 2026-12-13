// ISO 7064 MOD 11-2. Leave names, institution qualifiers and OpenAlex IDs intact.
export function normalizeLookup(input: string): string | null {
  const value = input.trim();
  if (value.length < 2 || value.length > 160) return null;
  if (!/orcid\.org|^[\dXx\s-]+$|^\d{4}-/i.test(value)) return value;
  const digits = value.replace(/^(https?:\/\/)?orcid\.org\//i, "").replace(/[-\s]/g, "").toUpperCase();
  if (!/^\d{15}[\dX]$/.test(digits)) return null;
  const total = digits.slice(0, 15).split("").reduce((n, d) => (n + Number(d)) * 2, 0);
  const check = (12 - total % 11) % 11;
  if (digits[15] !== (check === 10 ? "X" : String(check))) return null;
  return digits.match(/.{4}/g)!.join("-");
}
