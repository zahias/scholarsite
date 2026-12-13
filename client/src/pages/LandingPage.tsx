import GlobalNav from "@/components/GlobalNav";
import GlobalFooter from "@/components/GlobalFooter";
import SEO from "@/components/SEO";
import AuthorLookup from "@/components/AuthorLookup";
import Byline from "@/components/Byline";
import { PRICING, TRIAL_TERMS } from "@shared/pricing";
import "./byline.css";

export default function LandingPage() {
  return <div className="scholar-paper">
    <SEO title="Scholar.name — A personal website for your research"
      description="Preview your OpenAlex publications and create a personal academic website with monthly publication checks."
      url="https://scholar.name/" type="website" />
    <GlobalNav />
    <main id="main-content">
      <div className="spread">
        <section>
          <h1>A personal website for your research<span>.</span></h1>
          <p>Find your publications in OpenAlex and preview your portfolio. Scholar.name checks for new work every month.</p>
          <AuthorLookup />
        </section>
        <Byline />
      </div>
      <div className="spread">
        <h2>What changes each month?</h2>
        <section>
          <p>OpenAlex supplies titles, authors, journals and citations. A paper indexed on 12 May after a 1 May check can appear at the next successful check.</p>
          <p>You write your biography, choose featured papers and set the appearance of your site.</p>
          <a href="/faq">How to correct a record →</a>
        </section>
      </div>
      <div className="spread">
        <section>
          <h2>Choose your address</h2>
          <p>Starter includes a scholar.name address. Pro supports your own domain for ${PRICING.pro.monthly} per month.</p>
          <a href="/pricing">Compare plans →</a>
        </section>
        <section>
          <details><summary>What if a paper is missing?</summary>Check that OpenAlex lists it under your author ID. Use “Report an issue” on your profile to flag a missing or misattributed paper.</details>
          <details><summary>What if someone shares my name?</summary>Search by ORCID iD or add your institution after a comma. Check the papers before you sign up.</details>
          <details><summary>What happens after the trial?</summary>Without a paid plan, your portfolio stops being publicly accessible. Choose a plan to reactivate an approved portfolio.</details>
          <p>{TRIAL_TERMS}</p>
          <a className="ink" href="/signup">Start my free trial</a>
        </section>
      </div>
    </main>
    <GlobalFooter />
  </div>;
}
