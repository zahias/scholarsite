import GlobalNav from "@/components/GlobalNav";
import GlobalFooter from "@/components/GlobalFooter";
import SEO from "@/components/SEO";
import Byline from "@/components/Byline";
import { TRIAL_TERMS } from "@shared/pricing";
import "./byline.css";

export default function DemoPage() {
  return <div className="scholar-paper">
    <SEO title="Edward N. Lorenz — Historical portfolio example | Scholar.name"
      description="Explore a sample atmospheric science portfolio and open two papers by Edward N. Lorenz."
      url="https://scholar.name/demo" type="website" />
    <GlobalNav />
    <main id="main-content" className="sample">
      <Byline full />
      <p>{TRIAL_TERMS}</p>
      <a className="ink" href="/signup">Create my own site</a>
    </main>
    <GlobalFooter />
  </div>;
}
