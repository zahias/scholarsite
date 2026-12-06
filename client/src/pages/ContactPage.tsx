import { useState, useEffect } from "react";
import { useLocation, Link } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Send, Building2, Users, ArrowRight } from "lucide-react";
import GlobalNav from "@/components/GlobalNav";
import SEO from "@/components/SEO";

const baseContactSchema = z.object({
  fullName: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Please enter a valid email address"),
  institutionName: z.string(),
  teamSize: z.string(),
  message: z.string().min(10, "Please describe your needs (at least 10 characters)"),
});

type ContactFormData = z.infer<typeof baseContactSchema>;

// Individual researchers asking for help (plan changes, cancellations,
// OpenAlex fixes) were previously forced through the institution-sales form,
// which required an institution name and team size. `?topic=support` shows a
// plain help form instead; institution fields are only required for sales.
const buildContactSchema = (isSupport: boolean) =>
  baseContactSchema.superRefine((data, ctx) => {
    if (isSupport) return;
    if (data.institutionName.trim().length < 2) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["institutionName"], message: "Institution name is required" });
    }
    if (data.teamSize.trim().length < 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["teamSize"], message: "Please indicate team size" });
    }
  });

const inputStyle: React.CSSProperties = {
  width: "100%", padding: "11px 14px", fontSize: 14, fontFamily: "inherit",
  borderRadius: 9, border: "1px solid rgba(11,31,58,.14)", outline: "none",
  color: "#171C1F", background: "#fff", boxSizing: "border-box",
};

export default function ContactPage() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [isSubmitted, setIsSubmitted] = useState(false);
  const isSupport =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("topic") === "support";

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const form = useForm<ContactFormData>({
    resolver: zodResolver(buildContactSchema(isSupport)),
    defaultValues: {
      fullName: "",
      email: "",
      institutionName: "",
      teamSize: "",
      message: "",
    },
  });

  const submitMutation = useMutation({
    mutationFn: async (data: ContactFormData) => {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, planInterest: isSupport ? "support" : "institution" }),
      });
      if (!response.ok) throw new Error("Failed to submit inquiry");
      return response.json();
    },
    onSuccess: () => {
      setIsSubmitted(true);
      toast({ title: "Inquiry Submitted", description: "We'll get back to you within 1-2 business days." });
    },
    onError: () => {
      toast({ title: "Submission Failed", description: "Please try again or email us directly.", variant: "destructive" });
    },
  });

  const onSubmit = (data: ContactFormData) => submitMutation.mutate(data);

  if (isSubmitted) {
    return (
      <div style={{ minHeight: "100vh", background: "#F0F4F8" }}>
        <SEO title="Thank You — Scholar.name" description="Your inquiry has been submitted." url="https://scholar.name/contact" type="website" />
        <GlobalNav mode="landing" hideSignup hideLogin />

        <div className="max-w-2xl mx-auto px-4 py-20" aria-live="polite">
          <Card>
            <CardContent className="pt-12 pb-12 text-center">
              <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-6">
                <Send className="w-8 h-8 text-green-600" />
              </div>
              <h1 className="text-3xl font-bold mb-4">Thank You!</h1>
              <p className="text-muted-foreground mb-8 max-w-md mx-auto">
                Your inquiry has been submitted. Our team will review it and get back to you within 1-2 business days.
              </p>
              <Button onClick={() => navigate("/")} data-testid="button-back-home">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Home
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="public-page">
      <SEO
        title={isSupport ? "Contact Support — Scholar.name" : "Enterprise & Institutions — Scholar.name"}
        description={isSupport ? "Get help with your Scholar.name account, plan, or portfolio." : "Bring Scholar.name to your entire department or institution. Contact us for group and enterprise pricing."}
        url="https://scholar.name/contact"
        type="website"
      />
      <GlobalNav mode="landing" hideSignup hideLogin />

      <main className="public-main public-section">
      <div className="public-container-lg">
        <Button
          variant="ghost"
          className="mb-8"
          onClick={() => navigate("/")}
          data-testid="button-back-landing"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Home
        </Button>

        <div className="public-wide-split">
          <div>
            {isSupport ? (
              <div className="mb-10">
                <h1 className="text-3xl sm:text-5xl font-bold mb-5 leading-tight">How can we help?</h1>
                <p className="text-lg text-muted-foreground public-text-measure">
                  Questions about your account, plan, cancellation, or publications? Send us a message and we'll reply by email, usually within 1-2 business days.
                </p>
                <p className="text-sm text-muted-foreground mt-4">
                  Buying for a department?{" "}
                  <a href="/contact" className="underline font-medium">See institution plans →</a>
                </p>
              </div>
            ) : (
            <>
            <div className="scholar-nudge flex items-center gap-3 mb-8 p-4 rounded-xl">
              <ArrowRight className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm">
                <strong>Signing up as an individual researcher?</strong>{" "}
                <Link href="/signup" className="underline font-medium">
                  Create your portfolio directly →
                </Link>{" "}
                Need help with an existing account?{" "}
                <a href="/contact?topic=support" className="underline font-medium">Contact support →</a>
              </p>
            </div>

            <div className="mb-10">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 mb-5 rounded-full border border-primary/20 bg-primary/5 text-sm text-primary font-medium">
                <Building2 className="w-4 h-4" />
                Enterprise &amp; Institutions
              </div>
              <h1 className="text-3xl sm:text-5xl font-bold mb-5 leading-tight">Bring Scholar.name to your institution</h1>
              <p className="text-lg text-muted-foreground public-text-measure">
                Streamline research visibility for your department with custom onboarding, group pricing, and dedicated support.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 lg:grid-cols-1 gap-4">
              {[
                { icon: Users, title: "Group onboarding", desc: "We help migrate your department's profiles and set launch priorities." },
                { icon: Building2, title: "Custom branding", desc: "Match your institution's visual identity across researcher portfolios." },
                { icon: Send, title: "Dedicated support", desc: "Priority support for setup, rollout, and ongoing profile questions." },
              ].map((b) => (
                <div key={b.title} className="p-5 rounded-xl bg-white border border-slate-100">
                  <b.icon className="w-6 h-6 mb-3 text-primary" />
                  <p className="font-semibold text-sm">{b.title}</p>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{b.desc}</p>
                </div>
              ))}
            </div>
            </>
            )}
          </div>

        <Card className="public-card">
          <CardHeader>
            <CardTitle>{isSupport ? "Send us a message" : "Tell us about your institution"}</CardTitle>
            <CardDescription>
              {isSupport
                ? "Use the email address on your Scholar.name account so we can find it."
                : "We'll follow up within 1-2 business days with pricing and next steps."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="fullName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel htmlFor="fullName">Your Name *</FormLabel>
                        <FormControl>
                          <Input id="fullName" autoComplete="name" placeholder="Dr. Jane Smith" {...field} data-testid="input-name" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel htmlFor="email">{isSupport ? "Email" : "Work Email"} *</FormLabel>
                        <FormControl>
                          <Input id="email" autoComplete="email" placeholder="jane@university.edu" type="email" {...field} data-testid="input-email" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {!isSupport && (
                <div className="grid md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="institutionName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel htmlFor="institutionName">Institution / Department *</FormLabel>
                        <FormControl>
                          <Input id="institutionName" placeholder="MIT Department of Biology" {...field} data-testid="input-institution" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="teamSize"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel htmlFor="teamSize">Number of researchers *</FormLabel>
                        <FormControl>
                          <Input id="teamSize" placeholder="e.g. 25" {...field} data-testid="input-team-size" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                )}

                <FormField
                  control={form.control}
                  name="message"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel htmlFor="message">{isSupport ? "Your message" : "Tell us about your needs"} *</FormLabel>
                      <FormControl>
                        <Textarea
                          id="message"
                          placeholder={isSupport ? "What do you need help with? Include your portfolio address if you have one." : "Describe your use case, integration needs, timeline, or any questions..."}
                          className="min-h-[100px]"
                          {...field}
                          data-testid="textarea-message"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="w-full py-6"
                  disabled={submitMutation.isPending}
                  data-testid="button-submit-inquiry"
                >
                  {submitMutation.isPending ? "Sending…" : "Send Inquiry"}
                </Button>
              </form>
            </Form>

            <p style={{ fontSize: 12.5, textAlign: "center", color: "#75777E", marginTop: 14 }}>
              By submitting, you agree to our{" "}
              <Link href="/privacy" style={{ color: "#2563EB", textDecoration: "none" }}>Privacy Policy</Link>
              {" "}and{" "}
              <Link href="/terms" style={{ color: "#2563EB", textDecoration: "none" }}>Terms of Service</Link>.
            </p>
          </CardContent>
        </Card>
        </div>
      </div>
      </main>
    </div>
  );
}
