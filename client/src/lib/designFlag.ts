// Feature flag for the v2 visual redesign (see DESIGN_SYSTEM.md).
//
// Off by default. Turn it on for yourself with ?design=v2 (remembered in a
// cookie; ?design=v1 turns it off again), or for everyone by building with
// VITE_DESIGN_V2=1. When on, <html data-design="v2"> is set and the styles in
// styles/tokens-v2.css apply. Customer profile pages are not affected until
// the v2 templates are explicitly wired to it.

const COOKIE = "sn_design";

export function isDesignV2(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.design === "v2";
}

export function initDesignFlag(): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("design");
  if (requested === "v2" || requested === "v1") {
    document.cookie = `${COOKIE}=${requested}; path=/; max-age=${60 * 60 * 24 * 90}; SameSite=Lax`;
  }
  const fromCookie = document.cookie
    .split("; ")
    .find((c) => c.startsWith(COOKIE + "="))
    ?.split("=")[1];
  const choice = requested || fromCookie || (import.meta.env.VITE_DESIGN_V2 === "1" ? "v2" : "v1");
  if (choice === "v2") {
    document.documentElement.dataset.design = "v2";
  } else {
    delete document.documentElement.dataset.design;
  }
}
