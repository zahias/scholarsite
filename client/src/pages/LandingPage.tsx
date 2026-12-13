import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, Link } from "wouter";
import SEO from "@/components/SEO";
import GlobalNav from "@/components/GlobalNav";
import GlobalFooter from "@/components/GlobalFooter";
import { PRICING } from "@shared/pricing";
import {
  Search,
  Check,
  Globe,
  GraduationCap,
  FlaskConical,
  Building2,
  ChevronDown,
  Loader2,
  Mail,
  FileText,
  Handshake,
  ArrowRight,
} from "lucide-react";
import { faqs } from "@/data/faqData";
import { homepageFeatures, pricingPlans } from "@/data/marketingData";

// ───── Types ─────
interface AuthorSearchResult {
  id: string;
  display_name: string;
  hint: string;
  works_count: number;
  cited_by_count: number;
}
interface SearchResponse {
  results: AuthorSearchResult[];
}

// ───── Static data ─────
const personas = [
  {
    icon: GraduationCap,
    title: "PhD students",
    desc: "Build your first web presence before the job market opens up.",
  },
  {
    icon: FlaskConical,
    title: "Postdocs",
    desc: "One address to put on every grant application and lab introduction.",
  },
  {
    icon: Building2,
    title: "Faculty",
    desc: "A page you control, next to the department page you can\u2019t edit.",
  },
  {
    icon: Globe,
    title: "Global researchers",
    desc: "Priced for researchers outside rich institutions. No web developer, no hosting bill.",
  },
];

const useCases = [
  {
    icon: Mail,
    title: "Email signature",
    desc: "A short address instead of a Google Scholar URL with a user ID in it.",
  },
  {
    icon: FileText,
    title: "Grant applications",
    desc: 'For the form field that asks for your \u201cpersonal website.\u201d',
  },
  {
    icon: Handshake,
    title: "Collaboration",
    desc: "Possible co-authors see what you work on and your most-cited papers.",
  },
];

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Scholar.name",
  applicationCategory: "WebApplication",
  description: "Academic websites built from OpenAlex and kept up to date.",
  operatingSystem: "Web",
  offers: {
    "@type": "AggregateOffer",
    lowPrice: String(PRICING.starter.monthly),
    highPrice: String(PRICING.pro.monthly),
    priceCurrency: "USD",
    offerCount: "2",
  },
};

// ───── Component ─────
// The example site is a public OpenAlex preview of a well-known researcher
// who has died (see EXAMPLE_PROFILES in ResearcherProfile.tsx, which swaps the
// "Claim this profile" banner for an "example site" note). Set
// VITE_DEMO_PROFILE_PATH at build time to point somewhere else.
const DEMO_PROFILE_PATH: string = import.meta.env.VITE_DEMO_PROFILE_PATH || "/researcher/A5037710835";

export default function LandingPage() {
  const [, navigate] = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const { data: searchResults, isLoading: isSearching } = useQuery<SearchResponse>({
    queryKey: ["/api/openalex/autocomplete", debouncedQuery],
    queryFn: async () => {
      const response = await fetch(
        "/api/openalex/autocomplete?q=" + encodeURIComponent(debouncedQuery),
      );
      if (!response.ok) throw new Error("Search failed");
      return response.json();
    },
    enabled: debouncedQuery.length >= 2,
  });

  const handleSelectAuthor = useCallback(
    (authorId: string) => {
      setShowResults(false);
      setSearchQuery("");
      window.scrollTo(0, 0);
      navigate("/researcher/" + authorId);
    },
    [navigate],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const results = searchResults?.results || [];
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(prev + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(prev - 1, -1));
    } else if (e.key === "Enter" && selectedIndex >= 0 && results[selectedIndex]) {
      e.preventDefault();
      handleSelectAuthor(results[selectedIndex].id);
    } else if (e.key === "Escape") {
      setShowResults(false);
      inputRef.current?.blur();
    }
  };

  const resultsListId = "hero-search-results";
  const activeDescendant = selectedIndex >= 0 ? "search-result-" + selectedIndex : undefined;

  return (
    <div className="min-h-screen bg-white">
      <SEO
        title="Scholar.name — Academic Portfolio Website for Researchers"
        description="A website at yourname.scholar.name, built from your OpenAlex record and checked for new papers every month. 14 days free."
        url="https://scholar.name"
        type="website"
        structuredData={structuredData}
      />

      <GlobalNav mode="landing" />

      <main id="main-content">

        {/* ═══════ HERO ═══════ */}
        <section
          className="relative flex items-center hero-section text-white bg-[#0B1F3A]"
          style={{
            padding: "clamp(60px,10vh,110px) 0 clamp(70px,10vh,120px)",
            minHeight: "clamp(480px,64vh,600px)",
          }}
          aria-labelledby="hero-heading"
        >
          <div className="relative z-10 w-full max-w-[1200px] mx-auto px-8">
            <div className="text-center max-w-[880px] mx-auto">
              <h1
                id="hero-heading"
                className="font-serif font-medium text-white mb-5 leading-[1.04] tracking-[-0.02em]"
                style={{ fontSize: "clamp(40px,5.6vw,74px)" }}
              >
                Your research, one link, always up to date
              </h1>

              <p className="mb-8 text-white/75 text-lg max-w-[620px] mx-auto leading-[1.55]">
                Scholar.name builds your site at yourname.scholar.name from your OpenAlex record, then checks it for new papers every month. You write the bio once.
              </p>

              {/* Search bar */}
              <div className="relative max-w-[580px] mx-auto mb-5" ref={searchRef}>
                <label htmlFor="hero-search" className="block text-left text-[13px] text-white/70 mb-2">
                  Find your record. You&rsquo;ll see your site before you sign up.
                </label>
                <div className="flex items-center gap-3 rounded-md bg-white py-1.5 pr-1.5 pl-[18px]">
                  <Search className="w-5 h-5 text-gray-400 flex-shrink-0" aria-hidden="true" />
                  <input
                    ref={inputRef}
                    id="hero-search"
                    type="text"
                    placeholder="Your name, or your ORCID iD"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setShowResults(true); setSelectedIndex(-1); }}
                    onFocus={() => setShowResults(true)}
                    onKeyDown={handleKeyDown}
                    className="flex-1 border-0 outline-none text-[15px] text-gray-900 bg-transparent py-3.5 font-sans"
                    role="combobox"
                    aria-expanded={showResults && searchQuery.length >= 2}
                    aria-controls={resultsListId}
                    aria-activedescendant={activeDescendant}
                    aria-autocomplete="list"
                    data-testid="input-researcher-search"
                  />
                  {isSearching
                    ? <Loader2 className="w-4 h-4 animate-spin text-gray-400 mr-2 flex-shrink-0" aria-hidden="true" />
                    : (
                      <button
                        className="btn-navy px-4 py-2.5 rounded-md text-[14px] font-semibold"
                        onClick={() => { if (searchResults?.results?.[0]) handleSelectAuthor(searchResults.results[0].id); }}
                      >
                        <span className="hidden sm:inline">Search my name</span>
                        <span className="sm:hidden">Search</span>
                      </button>
                    )
                  }
                </div>

                {showResults && searchQuery.length >= 2 && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-md border border-gray-200 overflow-y-auto overscroll-contain text-left z-[60] max-h-[min(60vh,520px)] shadow-lg">
                    {isSearching ? (
                      <div className="p-6 text-center" role="status">
                        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-[#0B1F3A]" />
                        <p className="text-gray-500 text-sm">Searching OpenAlex…</p>
                      </div>
                    ) : searchResults?.results && searchResults.results.length > 0 ? (
                      <ul id={resultsListId} role="listbox" aria-label="Researcher search results">
                        {searchResults.results.map((r, i) => (
                          <li
                            key={r.id}
                            id={"search-result-" + i}
                            role="option"
                            aria-selected={i === selectedIndex}
                            className={
                              "flex items-center gap-3 px-4 py-3.5 border-b border-gray-100 last:border-0 cursor-pointer transition-colors " +
                              (i === selectedIndex ? "bg-[#F0F4F8]" : "hover:bg-[#F0F4F8]")
                            }
                            onClick={() => handleSelectAuthor(r.id)}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="text-[14px] font-medium text-[#0B1F3A] truncate">{r.display_name}</div>
                              {r.hint && <div className="text-[12px] text-gray-500 mt-0.5 truncate">{r.hint}</div>}
                              <div className="flex gap-2.5 text-[11px] text-gray-500 mt-0.5 font-mono">
                                <span>{r.works_count.toLocaleString()} works</span>
                                <span>{r.cited_by_count.toLocaleString()} citations</span>
                              </div>
                            </div>
                            <ArrowRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="p-6 text-center">
                        <p className="text-sm text-gray-600">OpenAlex has no one called &ldquo;{searchQuery}&rdquo;.</p>
                        <p className="text-xs text-gray-500 mt-1">
                          Try your ORCID iD, or add your institution after a comma. Still nothing?{" "}
                          <Link href="/signup" className="underline underline-offset-2" onClick={() => window.scrollTo(0, 0)}>
                            Sign up anyway
                          </Link>{" "}
                          and add your papers by DOI.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex gap-5 justify-center items-center flex-wrap text-[14px]">
                <Link
                  href="/signup"
                  className="text-white underline underline-offset-4 decoration-white/40 hover:decoration-white transition-colors"
                  onClick={() => window.scrollTo(0, 0)}
                  data-testid="button-free-trial"
                >
                  Start the 14-day trial
                </Link>
                <Link
                  href={DEMO_PROFILE_PATH}
                  className="text-white/70 hover:text-white underline underline-offset-4 decoration-white/30 transition-colors"
                  onClick={() => window.scrollTo(0, 0)}
                >
                  See an example site
                </Link>
              </div>
              <p className="text-white/55 text-[13px] mt-3">No card needed for the trial.</p>
            </div>
          </div>
        </section>

        {/* ═══════ DATA SOURCE ═══════ */}
        <section className="py-7 bg-white border-b border-gray-200 text-center text-[14px] text-gray-600" aria-label="Data source">
          <div className="max-w-[860px] mx-auto px-8">
            Your papers come from{" "}
            <a href="https://openalex.org" target="_blank" rel="noopener noreferrer" className="text-[#0B1F3A] font-medium underline underline-offset-3">
              OpenAlex
            </a>
            , the free, open index of more than 250 million scholarly works. We check each site against it once a month. If OpenAlex has something wrong, so will we, until you report it.
          </div>
        </section>

        {/* ═══════ WHAT IT DOES ═══════ */}
        <section id="features" className="py-[96px] bg-[#F5F6F8]" aria-labelledby="features-heading">
          <div className="max-w-[1040px] mx-auto px-8">
            <h2
              id="features-heading"
              className="font-serif font-medium text-[#0B1F3A] mb-12 max-w-[720px]"
              style={{ fontSize: "clamp(30px,3.4vw,44px)", lineHeight: 1.1, letterSpacing: "-0.015em" }}
            >
              What it does without being asked
            </h2>
            <div className="grid sm:grid-cols-3 gap-10">
              {homepageFeatures.map((f) => (
                <div key={f.title} className="border-t border-[#0B1F3A]/25 pt-5">
                  <h3 className="font-serif font-medium text-midnight mb-2.5 text-[21px] leading-[1.25]">{f.title}</h3>
                  <p className="text-[15px] text-gray-700 leading-relaxed">{f.description}</p>
                </div>
              ))}
            </div>
            <div className="mt-10">
              <Link
                href="/features"
                className="text-[15px] text-[#0B1F3A] font-medium underline underline-offset-4"
                onClick={() => window.scrollTo(0, 0)}
              >
                Everything it does
              </Link>
            </div>
          </div>
        </section>

        {/* ═══════ WHO IT'S FOR ═══════ */}
        <section className="py-[96px] bg-white" aria-labelledby="personas-heading">
          <div className="max-w-[1040px] mx-auto px-8">
            <h2
              id="personas-heading"
              className="font-serif font-medium text-[#0B1F3A] mb-12 max-w-[720px]"
              style={{ fontSize: "clamp(30px,3.4vw,44px)", lineHeight: 1.1, letterSpacing: "-0.015em" }}
            >
              Job market, grant cycle, tenure file
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-10">
              {personas.map((p) => (
                <div key={p.title} className="border-t border-[#0B1F3A]/25 pt-5">
                  <h3 className="font-serif font-medium text-midnight mb-2 text-lg leading-[1.25]">{p.title}</h3>
                  <p className="text-[14.5px] text-gray-700 leading-snug">{p.desc}</p>
                </div>
              ))}
            </div>
            <h3 className="font-serif font-medium text-[#0B1F3A] mt-16 mb-6 text-[24px]">
              Where people end up pasting the link
            </h3>
            <ul className="grid sm:grid-cols-3 gap-10">
              {useCases.map((u) => (
                <li key={u.title} className="border-t border-gray-200 pt-4">
                  <span className="font-medium text-midnight">{u.title}.</span>{" "}
                  <span className="text-[14.5px] text-gray-700">{u.desc}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ═══════ PRICING ═══════ */}
        <section id="pricing" className="py-[96px] bg-[#F5F6F8]" aria-labelledby="pricing-heading">
          <div className="max-w-[1040px] mx-auto px-8">
            <h2
              id="pricing-heading"
              className="font-serif font-medium text-[#0B1F3A] mb-3 max-w-[720px]"
              style={{ fontSize: "clamp(30px,3.4vw,44px)", lineHeight: 1.1, letterSpacing: "-0.015em" }}
            >
              Two plans, both free for 14 days
            </h2>
            <p className="text-[16px] text-gray-700 mb-10 max-w-[620px]">You get everything during the trial. Pick a plan when it ends, or let the site go offline.</p>
            <div className="grid sm:grid-cols-2 gap-5 max-w-[820px]">
              {pricingPlans.map((plan) => (
                <div
                  key={plan.name}
                  className="bg-white rounded-md p-7 flex flex-col gap-4 border border-gray-300"
                  data-testid={"card-pricing-" + plan.name.toLowerCase()}
                >
                  <div>
                    <h3 className="font-serif font-medium text-midnight mb-1 text-[21px]">{plan.name}</h3>
                    <p className="text-[13px] text-gray-600 mb-3">{plan.description}</p>
                    <span className="font-serif text-midnight text-[30px] font-medium">${plan.monthlyPrice.toFixed(2)}</span>
                    <span className="text-[13px] text-gray-600 ml-1">/month</span>
                  </div>
                  <ul className="flex flex-col gap-2">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-[13.5px] text-gray-700">
                        <Check className="w-4 h-4 text-[#2F6D3A] flex-shrink-0 mt-[2px]" aria-hidden="true" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="flex gap-6 flex-wrap mt-8 text-[15px]">
              <Link href="/signup" className="btn-navy px-6 py-3 rounded-md font-semibold" onClick={() => window.scrollTo(0, 0)}>
                Start the trial
              </Link>
              <Link href="/pricing" className="self-center text-[#0B1F3A] font-medium underline underline-offset-4" onClick={() => window.scrollTo(0, 0)}>
                Compare the plans
              </Link>
            </div>
          </div>
        </section>

        {/* ═══════ FAQ ═══════ */}
        <section className="py-[96px] bg-white" aria-labelledby="faq-heading">
          <div className="max-w-[1040px] mx-auto px-8">
            <h2
              id="faq-heading"
              className="font-serif font-medium text-[#0B1F3A] mb-10 max-w-[720px]"
              style={{ fontSize: "clamp(30px,3.4vw,44px)", lineHeight: 1.1, letterSpacing: "-0.015em" }}
            >
              Questions we get, especially about common surnames
            </h2>
            <div className="max-w-[760px] flex flex-col border-t border-gray-200">
              {faqs.slice(0, 4).map((faq, i) => {
                const isOpen = openFaq === i;
                return (
                  <div key={i} className="border-b border-gray-200">
                    <button
                      className="w-full flex justify-between items-center gap-5 py-5 text-[16px] font-medium text-[#0B1F3A] text-left bg-transparent border-0 cursor-pointer font-sans"
                      onClick={() => setOpenFaq(isOpen ? null : i)}
                      aria-expanded={isOpen}
                      aria-controls={"faq-a-" + i}
                    >
                      {faq.question}
                      <ChevronDown className={"w-4 h-4 flex-shrink-0 text-gray-500 transition-transform duration-150 " + (isOpen ? "rotate-180" : "")} aria-hidden="true" />
                    </button>
                    <div id={"faq-a-" + i} hidden={!isOpen}>
                      <p className="pb-5 text-[15px] text-gray-700 leading-relaxed">{faq.answer}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-8">
              <Link href="/faq" className="text-[15px] text-[#0B1F3A] font-medium underline underline-offset-4" onClick={() => window.scrollTo(0, 0)}>
                All questions
              </Link>
            </div>
          </div>
        </section>

        {/* ═══════ FINAL CTA ═══════ */}
        <section className="py-20 text-white bg-[#0B1F3A]" aria-label="Get started">
          <div className="max-w-[1040px] mx-auto px-8">
            <h2
              className="font-serif font-medium text-white mb-6 max-w-[760px]"
              style={{ fontSize: "clamp(28px,3.2vw,40px)", lineHeight: 1.15, letterSpacing: "-0.015em" }}
            >
              Type your name. If OpenAlex has your papers, you&rsquo;ll see your site before you decide to pay.
            </h2>
            <button
              type="button"
              className="btn-gold px-6 py-3 rounded-md text-[15px] font-semibold"
              onClick={() => { window.scrollTo(0, 0); setTimeout(() => inputRef.current?.focus(), 300); }}
            >
              Search my name
            </button>
            <p className="text-white/60 text-[13px] mt-4">14 days free. No card needed.</p>
          </div>
        </section>

      </main>

      <GlobalFooter />
    </div>
  );
}
