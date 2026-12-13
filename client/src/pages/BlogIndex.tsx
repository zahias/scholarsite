import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import GlobalNav from "@/components/GlobalNav";
import GlobalFooter from "@/components/GlobalFooter";
import SEO from "@/components/SEO";

const posts = [
  {
    slug: "google-scholar-vs-scholar-name",
    title: "Google Scholar Profile vs. Scholar.name: Which Is Better for Researchers?",
    excerpt: "Google Scholar is the default for academics — but it was never designed as a portfolio. Here's what it can't do, and how Scholar.name fills the gap.",
    category: "Comparison",
    date: "April 19, 2026",
    readingTime: "6 min",
  },
  {
    slug: "what-is-h-index",
    title: "What Is an H-Index and How Do You Track It?",
    excerpt: "The h-index is one of the most cited metrics in academic hiring and grant evaluation. Here's what it means, how it's calculated, and how to monitor yours automatically.",
    category: "Academic Metrics",
    date: "April 19, 2026",
    readingTime: "5 min",
  },
  {
    slug: "how-to-create-academic-portfolio",
    title: "How to Create an Academic Portfolio Website (Step by Step)",
    excerpt: "A step-by-step guide to an academic portfolio site — what to include, which tools to choose, and how to keep it updated without spending hours on maintenance.",
    category: "How-To Guide",
    date: "April 19, 2026",
    readingTime: "7 min",
  },
  {
    slug: "best-website-builders-researchers",
    title: "Best Personal Website Builders for Researchers in 2026",
    excerpt: "Comparing WordPress, Squarespace, Google Sites, ORCID, and Scholar.name — across setup time, cost, design quality, and the one feature most tools miss.",
    category: "Comparison",
    date: "April 19, 2026",
    readingTime: "5 min",
  },
  {
    slug: "academic-cv-vs-research-portfolio",
    title: "Academic CV vs. Research Portfolio Website: What's the Difference?",
    excerpt: "Your CV and your portfolio website serve different audiences at different moments. Here's how to think about both — and why every researcher needs each one.",
    category: "Career Advice",
    date: "April 19, 2026",
    readingTime: "4 min",
  },
];

const CATEGORY_COLORS: Record<string, string> = {
  "Comparison": "#0B1F3A",
  "Academic Metrics": "#001F41",
  "How-To Guide": "#7AA874",
  "Career Advice": "#6F5400",
  "Tools": "#6F5400",
  "All": "#0B1F3A",
};

const allCategories = ["All", ...Array.from(new Set(posts.map((p) => p.category)))];

function catColor(cat: string) {
  return CATEGORY_COLORS[cat] ?? "#0B1F3A";
}

function PostCard({ post, onClick }: { post: typeof posts[number]; onClick: () => void }) {
  return (
    <article onClick={onClick} className="group border-t border-midnight/20 pt-4 cursor-pointer">
      <span className="block text-[12px] text-[#5E5B55] mb-2">{post.category}</span>
      <h2 className="font-serif text-[19px] font-medium text-midnight leading-[1.3] mb-2 tracking-[-0.01em] group-hover:underline underline-offset-4">
        <a href={"/blog/" + post.slug} onClick={(e) => e.preventDefault()}>{post.title}</a>
      </h2>
      <p className="text-[14px] text-[#44474D] leading-[1.55] mb-3">{post.excerpt}</p>
      <div className="flex gap-3 text-xs text-[#5E5B55]">
        <span>{post.date}</span>
        <span aria-hidden="true">·</span>
        <span>{post.readingTime} read</span>
      </div>
    </article>
  );
}

export default function BlogIndex() {
  const [, navigate] = useLocation();
  const [activeCategory, setActiveCategory] = useState("All");

  useEffect(() => { window.scrollTo(0, 0); }, []);

  const filtered = activeCategory === "All" ? posts : posts.filter((p) => p.category === activeCategory);
  const [featured, ...rest] = filtered;

  return (
    <div className="public-page">
      <SEO
        title="Blog — Scholar.name | Research Portfolio & Academic Career Resources"
        description="Practical guides on academic portfolios, research metrics, career visibility, and how to stand out as a researcher online."
        url="https://scholar.name/blog"
        type="website"
      />
      <GlobalNav mode="landing" />

      <main className="public-main">
        {/* Masthead */}
        <section className="public-masthead">
          <div className="public-masthead-inner text-left">
            <h1 className="public-title max-w-[640px]" style={{ fontSize: "clamp(36px,5vw,64px)" }}>
              Notes on academic websites and research metrics
            </h1>
            <p className="public-copy max-w-[480px] m-0">
              Guides on personal research sites, citation metrics and what search committees look at.
            </p>
          </div>
        </section>

        {/* Category tabs */}
        <div className="border-b border-midnight/[.08] bg-white sticky top-[60px] z-10">
          <div className="max-w-[1280px] mx-auto px-8 flex gap-1 overflow-x-auto">
            {allCategories.map((cat) => (
              <button key={cat} onClick={() => setActiveCategory(cat)}
                className={`px-4 py-3.5 text-[13.5px] whitespace-nowrap transition-colors duration-150 -mb-px ${activeCategory === cat ? "font-semibold text-midnight border-b-2 border-warm" : "font-normal text-[#44474D] border-b-2 border-transparent"} bg-transparent border-t-0 border-x-0 cursor-pointer`}>
                {cat}
              </button>
            ))}
          </div>
        </div>

        <section className="public-section pt-12 pb-[72px]">
        <div className="public-container-lg">

          {/* Featured story */}
          {featured && (
            <article
              onClick={() => { window.scrollTo(0, 0); navigate("/blog/" + featured.slug); }}
              className="group mb-14 border-t-2 border-midnight pt-6 cursor-pointer max-w-[820px]">
              <span className="block text-[12px] text-[#5E5B55] mb-3">{featured.category}</span>
              <h2 className="font-serif font-medium text-midnight leading-[1.15] mb-3 tracking-[-0.015em] group-hover:underline underline-offset-4" style={{ fontSize: "clamp(24px,3vw,36px)" }}>
                <a href={"/blog/" + featured.slug} onClick={(e) => e.preventDefault()}>{featured.title}</a>
              </h2>
              <p className="text-[16px] text-[#44474D] leading-relaxed mb-4 max-w-[680px]">{featured.excerpt}</p>
              <div className="flex gap-3 text-[13px] text-[#5E5B55]">
                <span>{featured.date}</span><span aria-hidden="true">·</span><span>{featured.readingTime} read</span>
              </div>
            </article>
          )}

          {/* Post grid */}
          {rest.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", columnGap: 32, rowGap: 40 }} className="post-grid">
              <style>{`@media (max-width: 1120px) { .post-grid { grid-template-columns: repeat(3, 1fr) !important; } } @media (max-width: 900px) { .post-grid { grid-template-columns: repeat(2, 1fr) !important; } } @media (max-width: 560px) { .post-grid { grid-template-columns: 1fr !important; } }`}</style>
              {rest.map((post) => (
                <PostCard key={post.slug} post={post} onClick={() => { window.scrollTo(0, 0); navigate("/blog/" + post.slug); }} />
              ))}
            </div>
          )}

          {filtered.length === 0 && (
            <p className="text-center text-[#75777E] py-12 text-[15px]">No articles in this category yet.</p>
          )}
        </div>
        </section>

      </main>

      <GlobalFooter />
    </div>
  );
}
