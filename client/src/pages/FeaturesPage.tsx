import { useEffect } from "react";
import { useLocation } from "wouter";
import SEO from "@/components/SEO";
import GlobalNav from "@/components/GlobalNav";
import GlobalFooter from "@/components/GlobalFooter";
import { marketingFeatures } from "@/data/marketingData";


export default function FeaturesPage() {
  const [, navigate] = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div className="public-page">
      <SEO
        title="Features — Scholar.name"
        description="Auto-syncing publications, citation analytics, customizable themes, and more. See everything Scholar.name offers researchers."
        url="https://scholar.name/features"
        type="website"
      />
      <GlobalNav mode="landing" />

      <main className="public-main">
        {/* Hero */}
        <section className="public-masthead">
          <div className="public-masthead-inner text-left">
            <h1 className="public-title">
              What your site does, and what it leaves to you
            </h1>
            <p className="public-copy max-w-[640px] m-0">
              Your papers and citations come from OpenAlex and refresh every month. The bio, photo, featured papers and extra sections are yours to write.
            </p>
          </div>
        </section>

        {/* Feature grid */}
        <section className="public-section pb-[72px]">
          <div className="public-container-lg">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", columnGap: 32, rowGap: 40 }} className="features-grid">
              <style>{`@media (max-width: 1120px) { .features-grid { grid-template-columns: repeat(3, 1fr) !important; } } @media (max-width: 900px) { .features-grid { grid-template-columns: repeat(2, 1fr) !important; } } @media (max-width: 560px) { .features-grid { grid-template-columns: 1fr !important; } }`}</style>
              {marketingFeatures.map((f, i) => {
                return <FeatureCard key={i} f={f} />;
              })}
            </div>
          </div>
        </section>

        {/* CTA band */}
        <div className="public-cta-band px-8 py-16 text-center">
          <div className="public-cta-content max-w-[520px] mx-auto">
            <h2 className="font-serif font-medium text-white mb-3 tracking-[-0.015em]" style={{ fontSize: "clamp(24px,3vw,36px)" }}>
              Search your name and see your site first.
            </h2>
            <p className="text-[15.5px] text-white/65 mb-7">14 days free. No card needed.</p>
            <div className="flex gap-2.5 justify-center flex-wrap">
              <button
                onClick={() => { window.scrollTo(0, 0); navigate("/"); }}
                className="px-7 py-3 bg-warm text-on-secondary-container border-none rounded-[10px] text-[14.5px] font-bold cursor-pointer">
                Search my name
              </button>
              <button
                onClick={() => { window.scrollTo(0, 0); navigate("/pricing"); }}
                className="px-[22px] py-3 bg-white/10 text-white border border-white/[.18] rounded-[10px] text-[14.5px] font-semibold cursor-pointer">
                See the plans
              </button>
            </div>
          </div>
        </div>
      </main>

      <GlobalFooter />
    </div>
  );
}

function FeatureCard({ f }: { f: (typeof marketingFeatures)[number] }) {
  return (
    <div style={{ borderTop: "1px solid rgba(11,31,58,.25)", paddingTop: 20 }}>
      <h3 className="font-serif text-lg font-medium text-midnight mb-2 tracking-[-0.01em]">
        {f.title}
      </h3>
      <p className="text-sm text-[#44474D] leading-relaxed m-0">{f.description}</p>
    </div>
  );
}
