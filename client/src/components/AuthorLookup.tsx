import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { normalizeLookup } from "@shared/authorLookup";

interface Author {
  id: string;
  display_name: string;
  hint?: string;
  subject?: string;
  orcid?: string;
  works_count: number;
}

export default function AuthorLookup() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState<string | null>("");
  const search = useQuery<{ results: Author[] }>({
    queryKey: ["/api/openalex/autocomplete", query],
    enabled: !!query,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/openalex/autocomplete?q=" + encodeURIComponent(query!), { signal });
      if (!response.ok) throw new Error("Lookup unavailable");
      return response.json();
    },
  });
  const matches = search.data?.results ?? [];
  return <>
    <form role="search" onSubmit={event => {
      event.preventDefault();
      const next = normalizeLookup(input);
      if (next && query === next) void search.refetch();
      else setQuery(next);
    }}>
      <label htmlFor="author-name">Name or ORCID iD</label>
      <input id="author-name" data-testid="input-researcher-search" maxLength={160}
        value={input} onChange={event => { setInput(event.target.value); setQuery(""); }}
        aria-invalid={query === null} aria-describedby="lookup-status" />
      <button className="ink">Find my publications</button>
    </form>
    <div id="lookup-status" role="status">
      {query === null ? "Enter at least two characters or check all 16 characters of your ORCID iD."
        : !query ? "" : search.isFetching ? "Searching OpenAlex…"
        : search.isError ? "OpenAlex is unavailable. Please try again."
        : matches.length ? "Check the affiliation and papers before choosing a record."
        : "No matches. Try another spelling or your ORCID iD."}
    </div>
    {query && !search.isFetching && !search.isError && matches.map(author =>
      <a className="match" key={author.id} href={"/researcher/" + encodeURIComponent(author.id)} target="_blank" rel="noopener">
        <strong dir="auto">{author.display_name}</strong>
        <span>{[author.hint, author.subject, author.orcid].filter(Boolean).join(" · ")}</span>
        <span>{author.works_count.toLocaleString()} works · {author.id} · Preview in new tab ↗</span>
      </a>)}
    <details><summary>Can’t find your record?</summary>
      Try a published spelling, enter your name followed by a comma and institution, or use your ORCID iD. <a href="/contact">Contact support</a> if you still need help.
    </details>
  </>;
}
