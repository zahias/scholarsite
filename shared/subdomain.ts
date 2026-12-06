// Rules for the <name>.scholar.name address a researcher picks for their site.
// Shared by the signup form, the settings page and the server so they agree.

export const SUBDOMAIN_MIN_LENGTH = 3;
export const SUBDOMAIN_MAX_LENGTH = 40;

// Names the platform uses itself, or that would look official on a researcher site.
const RESERVED_SUBDOMAINS = new Set([
  "www", "app", "api", "admin", "administrator", "dashboard", "login", "logout", "signup",
  "register", "account", "accounts", "settings", "billing", "checkout", "pay", "payments",
  "mail", "email", "smtp", "imap", "pop", "ftp", "ns1", "ns2", "dns", "cdn", "static",
  "assets", "media", "files", "uploads", "img", "images", "blog", "news", "help", "support",
  "docs", "status", "about", "contact", "privacy", "terms", "legal", "security", "abuse",
  "scholar", "scholarname", "official", "team", "staff", "root", "test", "demo", "example",
  "dev", "staging", "beta", "preview", "researcher", "researchers", "profile", "profiles",
]);

const SUBDOMAIN_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

/**
 * Turns a name into a subdomain-safe slug: accents are dropped ("José" → "jose"),
 * anything that isn't a-z/0-9 becomes a hyphen. Names written entirely in a
 * non-Latin script come back empty, so the caller must offer a manual choice.
 */
export function slugifyForSubdomain(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[æÆ]/g, "ae")
    .replace(/[øØ]/g, "o")
    .replace(/[łŁ]/g, "l")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, SUBDOMAIN_MAX_LENGTH)
    .replace(/-+$/g, "");
}

export function suggestSubdomain(firstName: string, lastName: string): string {
  return slugifyForSubdomain(`${firstName} ${lastName}`.trim());
}

/** Returns an error message, or null when the address is well-formed and not reserved. */
export function validateSubdomain(subdomain: string): string | null {
  if (subdomain.length < SUBDOMAIN_MIN_LENGTH) {
    return `Use at least ${SUBDOMAIN_MIN_LENGTH} characters.`;
  }
  if (subdomain.length > SUBDOMAIN_MAX_LENGTH) {
    return `Use at most ${SUBDOMAIN_MAX_LENGTH} characters.`;
  }
  if (!SUBDOMAIN_PATTERN.test(subdomain)) {
    return "Use lowercase letters, numbers and hyphens, starting and ending with a letter or number.";
  }
  if (subdomain.includes("--")) {
    return "Don't use two hyphens in a row.";
  }
  if (RESERVED_SUBDOMAINS.has(subdomain)) {
    return "That address is reserved. Try adding your surname or initials.";
  }
  return null;
}
