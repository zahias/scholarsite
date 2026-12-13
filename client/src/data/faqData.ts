export interface FaqItem {
  question: string;
  answer: string;
}

export const faqs: FaqItem[] = [
  {
    question: "Where does the publication data come from?",
    answer:
      "All publication data comes from OpenAlex, a free and open index of 250\u202fM+ scholarly works. Claimed profiles check OpenAlex every 30 days. A successful check cannot display records that OpenAlex has not indexed yet. Use the \"Report an issue\" button on any profile page to flag data problems.",
  },
  {
    question: "How accurate is the publication matching?",
    answer:
      "Good for distinctive names, weaker for common ones. If you share a name with someone in your field, some of their papers may land on your record, or yours on theirs. You can see every attributed paper and flag the wrong ones with the \"Report an issue\" button. Adding your institution or ORCID iD when you search helps most.",
  },
  {
    question: "Can I edit my publications?",
    answer:
      "You control your bio, photo, theme and featured works, and you can add papers OpenAlex is missing by DOI or by hand. For mistakes in the OpenAlex record itself, use the \"Report an issue\" button and we\u2019ll help you request a correction at the source.",
  },
  {
    question: "Can I use my own domain?",
    answer:
      "On the Pro plan, yes (for example yourname.com). Starter sites live at yourname.scholar.name.",
  },
  {
    question: "What happens if I cancel?",
    answer:
      "Email support@scholar.name (there is a link in your dashboard settings) and we\u2019ll cancel it. Your site stays up until the billing period ends, then goes private. Nothing is deleted, so you can come back later.",
  },
  {
    question: "How does the auto-sync work?",
    answer:
      "Claimed profiles check OpenAlex every 30 days. Publications newly indexed by OpenAlex are then added automatically. Preview profiles fetch OpenAlex live when viewed, and you can also trigger a manual sync from your dashboard.",
  },
  {
    question: "Can I share my profile during the free trial?",
    answer:
      "Yes. Once we\u2019ve confirmed the profile is yours, the site is public for the whole 14-day trial. After the trial, pick a plan to keep it up.",
  },
];
