// Titles and descriptions for public marketing pages, rendered into the HTML
// <head> by the server (server/routes.ts) so link previews and crawlers that
// don't run JavaScript see the right page instead of the homepage's meta.
// The client-side SEO component sets the same tags once the app loads; keep
// the two in step when you edit a page's title or description.

export interface MarketingPageMeta {
  title: string;
  description: string;
  type?: "website" | "article";
}

export const DEFAULT_SHARE_IMAGE = "https://scholar.name/og-image.png";

export const MARKETING_META: Record<string, MarketingPageMeta> = {
  "/features": {
    title: "Features — Scholar.name",
    description: "What a Scholar.name site does on its own (publications, citations, your own address) and what it leaves to you.",
  },
  "/pricing": {
    title: "Pricing — Scholar.name",
    description: "Two plans for a research website at your own address. Both are free for 14 days.",
  },
  "/faq": {
    title: "FAQ — Scholar.name",
    description: "Where the data comes from, how matching works for common names, custom domains, cancelling and more.",
  },
  "/about": {
    title: "About Scholar.name",
    description: "Why Scholar.name exists, where its publication data comes from, what it gets wrong, and how to reach us.",
  },
  "/contact": {
    title: "Contact — Scholar.name",
    description: "Get help with your Scholar.name account, plan or site.",
  },
  "/demo": {
    title: "Example site — Scholar.name",
    description: "An example Scholar.name site, built from a public OpenAlex record.",
  },
  "/signup": {
    title: "Sign up — Scholar.name",
    description: "Your site at yourname.scholar.name, built from your OpenAlex record. 14 days free.",
  },
  "/privacy": {
    title: "Privacy Policy — Scholar.name",
    description: "How Scholar.name collects, uses and protects your personal information.",
  },
  "/terms": {
    title: "Terms of Service — Scholar.name",
    description: "The terms that govern your use of Scholar.name.",
  },
  "/blog": {
    title: "Blog — Scholar.name",
    description: "Guides on personal research sites, citation metrics and what search committees look at.",
  },
  "/blog/google-scholar-vs-scholar-name": {
    title: "Google Scholar Profile vs. Scholar.name: Which Is Better for Researchers?",
    description: "Google Scholar is the default for academics, but it was never designed as a portfolio. What it can't do, and how Scholar.name fills the gap.",
    type: "article",
  },
  "/blog/what-is-h-index": {
    title: "What Is an H-Index and How Do You Track It?",
    description: "What the h-index means, how it's calculated, and how to keep track of yours.",
    type: "article",
  },
  "/blog/how-to-create-academic-portfolio": {
    title: "How to Create an Academic Portfolio Website (Step by Step)",
    description: "What to include in an academic portfolio site, which tools to choose, and how to keep it current.",
    type: "article",
  },
  "/blog/best-website-builders-researchers": {
    title: "Best Personal Website Builders for Researchers in 2026",
    description: "WordPress, Squarespace, Google Sites, ORCID and Scholar.name compared on setup time, cost, design and upkeep.",
    type: "article",
  },
  "/blog/academic-cv-vs-research-portfolio": {
    title: "Academic CV vs. Research Portfolio Website: What's the Difference?",
    description: "Your CV and your website serve different readers at different moments. How to think about both.",
    type: "article",
  },
};
