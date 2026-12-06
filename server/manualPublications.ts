import fetch from "node-fetch";
import type { ManualPublication } from "@shared/schema";

// Shape a researcher-added publication like a synced OpenAlex one, so the
// public profile, insights and exports can treat both the same way.
export function manualToPublication(pub: ManualPublication) {
  return {
    id: pub.id,
    openalexId: null,
    workId: null,
    title: pub.title,
    authorNames: pub.authorNames,
    journal: pub.journal,
    publicationYear: pub.publicationYear,
    citationCount: 0,
    topics: null,
    doi: pub.doi ? `https://doi.org/${pub.doi}` : null,
    url: pub.url,
    isOpenAccess: false,
    publicationType: pub.publicationType,
    isReviewArticle: false,
    isFeatured: false,
    pdfUrl: null,
    isManual: true,
  };
}

/** "https://doi.org/10.1/abc", "doi:10.1/abc" or "10.1/abc" → "10.1/abc"; null if it isn't a DOI. */
export function normalizeDoi(value: string): string | null {
  const trimmed = value.trim().replace(/^doi:\s*/i, "").replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  return /^10\.\d{4,9}\/\S+$/.test(trimmed) ? trimmed.toLowerCase() : null;
}

export interface DoiMetadata {
  title: string;
  authorNames: string | null;
  journal: string | null;
  publicationYear: number | null;
  publicationType: string | null;
}

function withOpenAlexKey(url: string): string {
  const apiKey = process.env.OPENALEX_API_KEY;
  return apiKey ? `${url}${url.includes("?") ? "&" : "?"}api_key=${encodeURIComponent(apiKey)}` : url;
}

// OpenAlex first (same source as the rest of the profile), then Crossref,
// which registers most DOIs as soon as they're minted.
export async function lookupDoi(doi: string): Promise<DoiMetadata | null> {
  try {
    const response = await fetch(withOpenAlexKey(`https://api.openalex.org/works/doi:${encodeURIComponent(doi)}`), {
      signal: AbortSignal.timeout(10_000) as any,
    });
    if (response.ok) {
      const work = await response.json() as any;
      if (work?.title) {
        return {
          title: work.title,
          authorNames: (work.authorships ?? []).map((a: any) => a?.author?.display_name).filter(Boolean).join(", ") || null,
          journal: work.primary_location?.source?.display_name || null,
          publicationYear: work.publication_year || null,
          publicationType: work.type ? String(work.type).split("/").pop() || null : null,
        };
      }
    }
  } catch (error) {
    console.warn("[DOI] OpenAlex lookup failed:", error);
  }

  try {
    const response = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      headers: { "User-Agent": "Scholar.name/1.0 (https://scholar.name)" },
      signal: AbortSignal.timeout(10_000) as any,
    });
    if (response.ok) {
      const { message: work } = await response.json() as any;
      const title = Array.isArray(work?.title) ? work.title[0] : work?.title;
      if (title) {
        const dateParts = work.issued?.["date-parts"]?.[0] ?? work.published?.["date-parts"]?.[0];
        return {
          title,
          authorNames: (work.author ?? [])
            .map((a: any) => [a.given, a.family].filter(Boolean).join(" ") || a.name)
            .filter(Boolean)
            .join(", ") || null,
          journal: (Array.isArray(work["container-title"]) ? work["container-title"][0] : work["container-title"]) || work.publisher || null,
          publicationYear: dateParts?.[0] || null,
          publicationType: work.type || null,
        };
      }
    }
  } catch (error) {
    console.warn("[DOI] Crossref lookup failed:", error);
  }
  return null;
}
