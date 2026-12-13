import {
  BarChart3,
  Download,
  Globe,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { PRICING } from "@shared/pricing";

export const marketingFeatures = [
  {
    icon: RefreshCw,
    title: "New papers appear on their own",
    description: "Once a month we check OpenAlex for anything new under your name and add it. You never paste a citation.",
  },
  {
    icon: BarChart3,
    title: "Citations by year",
    description: "Citation counts, h-index and a publication timeline, taken from OpenAlex. We say where the numbers come from and where they fall short.",
  },
  {
    icon: Globe,
    title: "An address with your name in it",
    description: "yourname.scholar.name, or your own domain on the Pro plan. Short enough for an email signature.",
  },
  {
    icon: Palette,
    title: "Themes",
    description: "Pick the colours and look of your site. Switch any time without losing anything.",
  },
  {
    icon: Users,
    title: "Co-Author Network",
    description: "See co-author connections and institutional relationships across your publication history.",
  },
  {
    icon: Download,
    title: "Research Passport",
    description: "A one-page PDF summary for tenure files, grant appendices and job applications.",
  },
  {
    icon: ShieldCheck,
    title: "Privacy Controls",
    description: "Control what is visible and report publication metadata that needs correction at its source.",
  },
  {
    icon: Sparkles,
    title: "Search-Ready Metadata",
    description: "Structured metadata and social previews help your portfolio appear clearly when shared or indexed.",
  },
] as const;

export const homepageFeatures = marketingFeatures.slice(0, 3);

export const pricingPlans = [
  {
    name: "Starter",
    monthlyPrice: PRICING.starter.monthly,
    yearlyPrice: PRICING.starter.yearly,
    yearlySavings: 24,
    description: "Your site at yourname.scholar.name",
    features: [
      "scholar.name subdomain",
      "Publication analytics",
      "Color themes",
      "Monthly data sync",
      "Email support",
    ],
    highlighted: false,
  },
  {
    name: "Pro",
    monthlyPrice: PRICING.pro.monthly,
    yearlyPrice: PRICING.pro.yearly,
    yearlySavings: 48,
    description: "Adds your own domain and the PDF summary",
    features: [
      "Everything in Starter",
      "Custom domain (yourname.com)",
      "Research Passport download",
      "Priority support",
    ],
    highlighted: false,
  },
] as const;
