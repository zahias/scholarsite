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
  GraduationCap,
  ChevronDown,
  Loader2,
  Mail,
  FileText,
  Handshake,
  ArrowRight,
} from "lucide-react";
import { faqs } from "@/data/faqData";
import { pricingPlans } from "@/data/marketingData";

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
const steps = [
  {
    title: "Find yourself",
    desc: "Search your name or ORCID iD. We match you against 250 million works in OpenAlex.",
  },
  {
    title: "Confirm your papers",
    desc: "Tick the publications that are yours and hide any that aren\u2019t. That\u2019s the only editing you have to do.",
  },
  {
    title: "Share one link",
    desc: "Put yourname.scholar.name in your email signature, CV and grant forms. It checks for new work every month.",
  },
];

// The example site on the landing page. Titles and venues are fixed facts;
// the counts come live from OpenAlex so they are never invented.
const EXAMPLE_AUTHOR_ID = "A5037710835";
const examplePapers = [
  { title: "Space-Time Approach to Non-Relativistic Quantum Mechanics", venue: "Reviews of Modern Physics, 1948" },
  { title: "Space-Time Approach to Quantum Electrodynamics", venue: "Physical Review, 1949" },
  { title: "Simulating Physics with Computers", venue: "International Journal of Theoretical Physics, 1982" },
];
interface ExampleAuthor {
  works_count: number;
  cited_by_count: number;
  summary_stats?: { h_index?: number };
}
const formatCount = (n: number) =>
  n >= 10000 ? Math.round(n / 1000) + "k" : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(n);

const useCases = [
  {
    icon: Mail,
    title: "Email signature",
    desc: "A clean, memorable address instead of a long Google Scholar URL.",
  },
  {
    icon: FileText,
    title: "Grant applications",
    desc: "Point reviewers to a portfolio that is current on the day they read it.",
  },
  {
    icon: Handshake,
    title: "Collaboration",
    desc: "Let potential co-authors see your topics and top papers at a glance.",
  },
];

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Scholar.name",
  applicationCategory: "WebApplication",
  description: "Professional research portfolio platform for academics.",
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
// Set VITE_DEMO_PROFILE_PATH at build time to a claimed, fully set-up
// showcase portfolio; the fallback is a public OpenAlex preview.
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

  const { data: exampleAuthor } = useQuery<ExampleAuthor>({
    queryKey: ["/api/openalex/author", EXAMPLE_AUTHOR_ID],
    queryFn: async () => {
      const response = await fetch("/api/openalex/author/" + EXAMPLE_AUTHOR_ID);
      if (!response.ok) throw new Error("Example profile unavailable");
      return response.json();
    },
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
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
        description="Professional research portfolios for academics. Showcase publications, citations & impact — auto-updated from OpenAlex."
        url="https://scholar.name"
        type="website"
        structuredData={structuredData}
      />

      <GlobalNav mode="landing" />

      <main id="main-content">

        {/* Hero: solid navy, centred, search first */}
        <section
          className="relative text-white bg-midnight pt-[clamp(56px,9vh,96px)] pb-[clamp(150px,20vh,220px)]"
          aria-labelledby="hero-heading"
        >
          <div className="w-full max-w-[1160px] mx-auto px-6 sm:px-8">
            <div className="text-center max-w-[920px] mx-auto">
              <h1
                id="hero-heading"
                className="font-serif font-medium text-white mb-6 leading-[1.02] tracking-[-0.02em]"
                style={{ fontSize: "clamp(42px,6vw,80px)" }}
              >
                Your research, one link,{" "}
                <em className="font-serif italic font-medium text-warm">
                  always up to date
                </em>
              </h1>
              <p className="mb-9 text-white/75 text-[17px] sm:text-[19px] max-w-[600px] mx-auto leading-[1.55]">
                Scholar.name creates a professional academic portfolio from your publications. No manual entry, no maintenance.
              </p>
              <div className="relative max-w-[580px] mx-auto" ref={searchRef}>
                <div className="flex items-center gap-3 rounded-[14px] bg-white py-1.5 pr-1.5 pl-[18px] shadow-[0_20px_60px_-20px_rgba(0,0,0,.5)]">
                  <Search className="w-5 h-5 text-gray-400 flex-shrink-0" aria-hidden="true" />
                  <input
                    ref={inputRef}
                    type="text"
                    placeholder="Search by name or ORCID iD…"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setShowResults(true); setSelectedIndex(-1); }}
                    onFocus={() => setShowResults(true)}
                    onKeyDown={handleKeyDown}
                    className="flex-1 min-w-0 border-0 outline-none text-[15px] text-gray-900 bg-transparent py-3.5 font-sans"
                    role="combobox"
                    aria-expanded={showResults && searchQuery.length >= 2}
                    aria-controls={resultsListId}
                    aria-activedescendant={activeDescendant}
                    aria-autocomplete="list"
                    aria-label="Search for any researcher by name"
                    data-testid="input-researcher-search"
                  />
                  {isSearching
                    ? <Loader2 className="w-4 h-4 animate-spin text-gray-400 mr-2 flex-shrink-0" aria-hidden="true" />
                    : (
                      <button
                        className="btn-navy shrink-0 px-4 py-2.5 rounded-lg text-[14px] font-semibold"
                        onClick={() => { if (searchResults?.results?.[0]) handleSelectAuthor(searchResults.results[0].id); }}
                        aria-label="Search"
                      >
                        Search
                      </button>
                    )
                  }
                </div>

                {showResults && searchQuery.length >= 2 && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-[14px] overflow-y-auto overscroll-contain text-left z-[60] max-h-[min(60vh,520px)] shadow-[0_20px_60px_-20px_rgba(0,0,0,.4)]">
                    {isSearching ? (
                      <div className="p-6 text-center" role="status">
                        <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-[#0B1F3A]" />
                        <p className="text-gray-500 text-sm">Searching researchers…</p>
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
                            <div className="w-9 h-9 rounded-full bg-[rgba(11,31,58,.08)] flex items-center justify-center text-[#0B1F3A] flex-shrink-0">
                              <GraduationCap className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-[14px] font-medium text-[#0B1F3A] truncate">{r.display_name}</div>
                              {r.hint && <div className="text-[12px] text-gray-500 mt-0.5 truncate">{r.hint}</div>}
                              <div className="flex gap-2.5 text-[11px] text-gray-400 mt-0.5">
                                <span>{r.works_count.toLocaleString()} publications</span>
                                <span>{r.cited_by_count.toLocaleString()} citations</span>
                              </div>
                            </div>
                            <ArrowRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="p-6 text-center">
                        <Search className="h-6 w-6 mx-auto mb-2 text-gray-300" />
                        <p className="text-sm text-gray-500">No researchers found for &ldquo;{searchQuery}&rdquo;</p>
                        <p className="text-xs text-gray-400 mt-1">Try your ORCID iD, or add your institution after a comma.</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="flex gap-5 justify-center items-center flex-wrap mt-6">
                <Link
                  href="/signup"
                  className="btn-gold inline-flex items-center min-h-[44px] px-6 rounded-lg text-[15px] font-semibold"
                  onClick={() => window.scrollTo(0, 0)}
                  data-testid="button-free-trial"
                >
                  Start free 14-day trial
                </Link>
                <Link
                  href={DEMO_PROFILE_PATH}
                  className="text-white/85 hover:text-white text-[15px] underline underline-offset-4"
                  onClick={() => window.scrollTo(0, 0)}
                >
                  See an example site
                </Link>
              </div>
              <p className="text-white/55 text-[13px] mt-4">
                No credit card required. Full access for 14 days. Cancel anytime.
              </p>
            </div>
          </div>
        </section>

        {/* Example site, overlapping the hero */}
        <section className="bg-[#F4F6F9]" aria-label="Example site">
          <div className="max-w-[1160px] mx-auto px-4 sm:px-8">
            <div className="relative -mt-[120px] sm:-mt-[170px] max-w-[980px] mx-auto bg-white rounded-[14px] border border-[#DDE3EC] overflow-hidden shadow-[0_30px_80px_-30px_rgba(11,31,58,.45)]">
              <div className="h-10 bg-[#EEF1F6] flex items-center gap-2 px-4" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-[#CDD5E1]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#CDD5E1]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#CDD5E1]" />
                <span className="ml-4 bg-white rounded-md px-3.5 py-1 text-[12px] text-[#5A6478]">feynman.scholar.name</span>
              </div>
              <div className="grid md:grid-cols-[1.1fr_1fr]">
                <div className="px-6 py-7 sm:px-10 sm:py-9 border-b md:border-b-0 md:border-r border-[#E6EAF0]">
                  <span className="inline-block text-[12px] text-[#7A5A00] bg-[#FFF4D1] rounded px-2 py-0.5 mb-4">
                    Example site, not affiliated
                  </span>
                  <h2 className="font-serif font-medium text-midnight text-[28px] sm:text-[36px] leading-[1.1]">Richard P. Feynman</h2>
                  <p className="text-[15px] text-[#5A6478] mt-1.5 mb-5">Theoretical physics, California Institute of Technology</p>
                  {exampleAuthor && (
                    <dl className="flex gap-7 mb-5">
                      {[
                        { n: formatCount(exampleAuthor.works_count), l: "Works" },
                        { n: formatCount(exampleAuthor.cited_by_count), l: "Citations" },
                        ...(exampleAuthor.summary_stats?.h_index
                          ? [{ n: String(exampleAuthor.summary_stats.h_index), l: "h-index" }]
                          : []),
                      ].map((s) => (
                        <div key={s.l} className="flex flex-col-reverse">
                          <dt className="text-[12px] text-[#5A6478] mt-0.5">{s.l}</dt>
                          <dd className="font-serif text-[30px] text-midnight leading-none">{s.n}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <ul className="flex flex-wrap gap-2" aria-label="Research topics">
                    {["Quantum electrodynamics", "Path integrals", "Superfluid helium", "Quantum computing"].map((t) => (
                      <li key={t} className="text-[12.5px] px-2.5 py-1 rounded-full bg-[#EEF1F6] text-midnight">{t}</li>
                    ))}
                  </ul>
                </div>
                <div className="px-6 py-5 sm:px-8 sm:py-7">
                  <h3 className="text-[13px] font-semibold text-[#5A6478] mb-1.5">Most cited</h3>
                  <ul>
                    {examplePapers.map((p) => (
                      <li key={p.title} className="py-3.5 border-b last:border-0 border-[#EEF1F6]">
                        <p className="font-serif text-[17px] leading-[1.3] text-midnight">{p.title}</p>
                        <p className="text-[12.5px] text-[#5A6478] mt-1">{p.venue}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
            <p className="text-center text-[13px] text-[#5A6478] mt-5">
              Built from public records in{" "}
              <a href="https://openalex.org" target="_blank" rel="noopener noreferrer" className="text-midnight underline underline-offset-2">
                OpenAlex
              </a>
              , the free and open catalogue of 250M+ research works.
            </p>
          </div>
        </section>

        {/* How it works: a real sequence, so numbered */}
        <section id="features" className="bg-[#F4F6F9] pt-24 sm:pt-[120px]" aria-labelledby="steps-heading">
          <div className="max-w-[1160px] mx-auto px-6 sm:px-8">
            <h2 id="steps-heading" className="font-serif font-medium text-midnight mb-4 leading-[1.08] tracking-[-0.015em]" style={{ fontSize: "clamp(34px,3.6vw,48px)" }}>
              Live in three steps
            </h2>
            <p className="text-[17px] sm:text-[18px] leading-[1.6] text-[#46516A] max-w-[560px]">
              You don&rsquo;t build a page. You confirm one we&rsquo;ve already drafted from the open record of your work.
            </p>
            <ol className="grid md:grid-cols-3 gap-8 md:gap-12 mt-12 sm:mt-14 border-t border-[#D5DCE6] pt-9">
              {steps.map((s, i) => (
                <li key={s.title}>
                  <span className="block font-serif text-[44px] leading-none text-[#B38600]" aria-hidden="true">{i + 1}</span>
                  <h3 className="text-[19px] font-semibold text-midnight mt-3.5 mb-2">{s.title}</h3>
                  <p className="text-[15.5px] leading-[1.6] text-[#46516A]">{s.desc}</p>
                </li>
              ))}
            </ol>
            <p className="mt-10">
              <Link href="/features" className="text-midnight font-semibold underline underline-offset-4 text-[15px]" onClick={() => window.scrollTo(0, 0)}>
                See all features
              </Link>
            </p>
          </div>
        </section>

        {/* Where you'll use it */}
        <section className="bg-[#F4F6F9] pt-24 sm:pt-[120px]" aria-labelledby="usecases-heading">
          <div className="max-w-[1160px] mx-auto px-6 sm:px-8 grid md:grid-cols-2 gap-10 md:gap-16 items-center">
            <div>
              <h2 id="usecases-heading" className="font-serif font-medium text-midnight mb-4 leading-[1.08] tracking-[-0.015em]" style={{ fontSize: "clamp(34px,3.6vw,48px)" }}>
                One link, everywhere it matters
              </h2>
              <p className="text-[17px] sm:text-[18px] leading-[1.6] text-[#46516A] max-w-[560px]">
                Replace the outdated faculty page and the Google Doc CV. Send one address that always shows your current work.
              </p>
            </div>
            <ul className="grid gap-3.5">
              {useCases.map((u) => (
                <li key={u.title} className="bg-white rounded-[10px] border border-[#E1E6EE] px-5 py-5 flex gap-4 items-start">
                  <u.icon className="w-[22px] h-[22px] text-midnight shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-[16px] font-semibold text-midnight mb-1">{u.title}</h3>
                    <p className="text-[14.5px] leading-[1.55] text-[#46516A]">{u.desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="bg-[#F4F6F9] pt-24 sm:pt-[120px] text-center" aria-labelledby="pricing-heading">
          <div className="max-w-[1160px] mx-auto px-6 sm:px-8">
            <h2 id="pricing-heading" className="font-serif font-medium text-midnight mb-4 leading-[1.08] tracking-[-0.015em]" style={{ fontSize: "clamp(34px,3.6vw,48px)" }}>
              Simple pricing
            </h2>
            <p className="text-[17px] sm:text-[18px] leading-[1.6] text-[#46516A] max-w-[560px] mx-auto">
              Start with full access for 14 days. Choose a plan when you&rsquo;re ready.
            </p>
            <div className="grid sm:grid-cols-2 gap-6 max-w-[820px] mx-auto mt-12 text-left">
              {pricingPlans.map((plan) => (
                <div
                  key={plan.name}
                  className={`bg-white rounded-[14px] p-8 flex flex-col ${plan.highlighted ? "border-2 border-warm" : "border border-[#DDE3EC]"}`}
                  data-testid={"card-pricing-" + plan.name.toLowerCase()}
                >
                  <h3 className="text-[20px] font-semibold text-midnight">{plan.name}</h3>
                  <p className="text-[14px] text-[#5A6478] mt-1">{plan.description}</p>
                  <p className="mt-4">
                    <span className="font-serif text-[46px] text-midnight leading-none">${plan.monthlyPrice.toFixed(2)}</span>
                    <span className="text-[15px] text-[#5A6478]"> / month</span>
                  </p>
                  <ul className="flex flex-col gap-2.5 mt-6 mb-7 flex-1">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5 text-[15px] text-[#2C3850]">
                        <Check className="w-4 h-4 text-[#B38600] shrink-0 mt-[3px]" aria-hidden="true" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/signup"
                    className={`${plan.highlighted ? "btn-gold" : "btn-navy"} flex items-center justify-center min-h-[44px] rounded-lg text-[15px] font-semibold`}
                    onClick={() => window.scrollTo(0, 0)}
                  >
                    Start free trial
                  </Link>
                </div>
              ))}
            </div>
            <p className="mt-6">
              <Link href="/pricing" className="text-midnight font-semibold underline underline-offset-4 text-[15px]" onClick={() => window.scrollTo(0, 0)}>
                Compare plans in detail
              </Link>
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section className="bg-[#F4F6F9] py-24 sm:py-[120px]" aria-labelledby="faq-heading">
          <div className="max-w-[760px] mx-auto px-6 sm:px-8">
            <h2 id="faq-heading" className="font-serif font-medium text-midnight mb-8 text-center leading-[1.08] tracking-[-0.015em]" style={{ fontSize: "clamp(34px,3.6vw,48px)" }}>
              Questions researchers ask
            </h2>
            <div className="border-t border-[#D5DCE6]">
              {faqs.slice(0, 4).map((faq, i) => {
                const isOpen = openFaq === i;
                return (
                  <div key={i} className="border-b border-[#D5DCE6]">
                    <button
                      className="w-full flex justify-between items-center gap-5 py-5 text-[16px] font-semibold text-midnight text-left bg-transparent border-0 cursor-pointer"
                      onClick={() => setOpenFaq(isOpen ? null : i)}
                      aria-expanded={isOpen}
                      aria-controls={"faq-a-" + i}
                    >
                      {faq.question}
                      <ChevronDown className={"w-5 h-5 shrink-0 text-[#5A6478] transition-transform " + (isOpen ? "rotate-180" : "")} aria-hidden="true" />
                    </button>
                    <div id={"faq-a-" + i} hidden={!isOpen}>
                      <p className="pb-5 text-[15px] text-[#46516A] leading-relaxed">{faq.answer}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-center mt-8">
              <Link href="/faq" className="text-midnight font-semibold underline underline-offset-4 text-[15px]" onClick={() => window.scrollTo(0, 0)}>
                All questions
              </Link>
            </p>
          </div>
        </section>

        {/* Final call to action */}
        <section className="py-24 text-center text-white bg-midnight" aria-labelledby="cta-heading">
          <div className="max-w-[640px] mx-auto px-6 sm:px-8">
            <h2 id="cta-heading" className="font-serif font-medium text-white mb-4 leading-[1.08] tracking-[-0.015em]" style={{ fontSize: "clamp(34px,3.6vw,48px)" }}>
              Ready to share your research?
            </h2>
            <p className="text-white/75 mb-8 text-[17px] sm:text-[19px] leading-[1.55]">
              Replace the faculty page you never update with one that updates itself.
            </p>
            <Link
              href="/signup"
              className="btn-gold inline-flex items-center min-h-[44px] px-7 rounded-lg text-[15px] font-semibold"
              onClick={() => window.scrollTo(0, 0)}
            >
              Start free 14-day trial
            </Link>
          </div>
        </section>

      </main>

      <GlobalFooter />
    </div>
  );
}
