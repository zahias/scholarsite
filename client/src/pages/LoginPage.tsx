import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { useForm, type ControllerRenderProps } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, useFormField } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import SEO from "@/components/SEO";
import { Eye, EyeOff, Loader2, BookOpen } from "lucide-react";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormData = z.infer<typeof loginSchema>;

// FormControl's Slot only forwards id/aria-describedby to its direct child, but the
// show/hide toggle needs a wrapping <div>. useFormField() must be called from a
// component actually rendered inside <FormItem>'s subtree (context is tree-position
// based, not call-order based) — hence this is its own component, not inline logic.
function PasswordField({ showPassword, onToggleShow, field }: {
  showPassword: boolean;
  onToggleShow: () => void;
  field: ControllerRenderProps<LoginFormData, "password">;
}) {
  const { formItemId, formDescriptionId, formMessageId, error } = useFormField();
  return (
    <div className="relative">
      <input type={showPassword ? "text" : "password"} placeholder="••••••••" autoComplete="current-password"
        id={formItemId}
        aria-describedby={!error ? formDescriptionId : `${formDescriptionId} ${formMessageId}`}
        aria-invalid={!!error}
        className="w-full py-2.5 pl-3 pr-10 text-[14.5px] text-[#171C1F] bg-white border border-midnight/[.14] rounded-lg outline-none"
        {...field} />
      <button type="button" aria-label={showPassword ? "Hide password" : "Show password"}
        onClick={onToggleShow}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 bg-transparent border-none cursor-pointer text-[#75777E] p-0.5">
        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

export default function LoginPage() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const loginMutation = useMutation({
    mutationFn: async (data: LoginFormData) => {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Login failed");
      }
      return response.json();
    },
    onSuccess: (data) => {
      toast({ title: "Welcome back!", description: "Redirecting to your dashboard..." });
      if (data.user?.role === "admin") navigate("/admin");
      else navigate("/dashboard");
    },
    onError: (error: Error) => {
      toast({ title: "Login failed", description: error.message, variant: "destructive" });
    },
  });

  const onSubmit = (data: LoginFormData) => loginMutation.mutate(data);

  return (
    <div className="auth-page-shell">
      <SEO
        title="Sign In — Scholar.name"
        description="Sign in to manage your academic portfolio on Scholar.name."
        url="https://scholar.name/login"
        type="website"
      />

      {/* Auth-mode nav */}
      <nav className="bg-white/90 backdrop-blur-[14px] border-b border-midnight/[.08] sticky top-0 z-50">
        <div className="max-w-[1200px] mx-auto px-8 py-2.5 flex items-center justify-between">
          <a href="/" className="flex items-center gap-2.5 font-serif text-lg font-semibold text-midnight no-underline tracking-[-0.01em]">
            <BookOpen size={22} className="text-midnight" />
            Scholar.name
          </a>
          <a href="/" className="text-[13.5px] text-[#44474D] no-underline">← Back to Home</a>
        </div>
      </nav>

      {/* Page body */}
      <div className="flex-1 flex items-center justify-center px-6 py-12 relative">

        {/* SVG decorative backdrop */}
        <div className="auth-backdrop" aria-hidden="true">
          <svg width="100%" height="100%" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" fill="none" xmlns="http://www.w3.org/2000/svg" className="absolute inset-0">
            <defs>
              <radialGradient id="lgold" cx="75%" cy="20%" r="50%">
                <stop offset="0%" stopColor="#FFC72E" stopOpacity=".18" />
                <stop offset="100%" stopColor="#FFC72E" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="lnavy" cx="20%" cy="80%" r="50%">
                <stop offset="0%" stopColor="#0B1F3A" stopOpacity=".08" />
                <stop offset="100%" stopColor="#0B1F3A" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="1200" height="800" fill="url(#lgold)" />
            <rect width="1200" height="800" fill="url(#lnavy)" />
            <path d="M-80 600 Q200 100 600 400 T1280 200" stroke="rgba(11,31,58,.06)" strokeWidth="1.5" fill="none" />
            <path d="M-100 700 Q300 300 700 500 T1300 100" stroke="rgba(255,199,46,.12)" strokeWidth="1" fill="none" />
          </svg>
        </div>

        {/* Card */}
        <div className="auth-card relative z-10 px-9 pt-9 pb-7">

          {/* Header */}
          <div className="text-center mb-7">
            <div className="w-12 h-12 rounded-full bg-midnight/[.06] flex items-center justify-center mx-auto mb-4">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0B1F3A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/>
              </svg>
            </div>
            <h1 className="font-serif text-[26px] font-medium text-midnight mb-1.5 tracking-[-0.015em]">Welcome back</h1>
            <p className="text-sm text-[#44474D] m-0">Sign in to manage your research portfolio</p>
          </div>

          {/* Email/password form */}
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3.5">

              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem className="flex flex-col gap-1.5">
                  <FormLabel className="text-[13px] text-midnight font-medium">Email</FormLabel>
                  <FormControl>
                    <input type="email" placeholder="jane.smith@university.edu" autoComplete="email"
                      className="w-full px-3 py-2.5 text-[14.5px] text-[#171C1F] bg-white border border-midnight/[.14] rounded-lg outline-none"
                      {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="password" render={({ field }) => (
                <FormItem className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <FormLabel className="text-[13px] text-midnight font-medium">Password</FormLabel>
                    <a href="/forgot-password" className="text-xs text-[#44474D] underline decoration-warm underline-offset-2">Forgot password?</a>
                  </div>
                  <PasswordField showPassword={showPassword} onToggleShow={() => setShowPassword(!showPassword)} field={field} />
                  <FormMessage />
                </FormItem>
              )} />


              <button type="submit" disabled={loginMutation.isPending}
                className={`w-full px-5 py-3 ${loginMutation.isPending ? "bg-[#9AA3B2] cursor-not-allowed" : "bg-midnight cursor-pointer"} text-white rounded-lg text-sm font-semibold border-none flex items-center justify-center gap-2 mt-1`}>
                {loginMutation.isPending ? <><Loader2 size={16} className="animate-spin" /> Signing in...</> : "Sign in"}
              </button>
            </form>
          </Form>

          {/* Footer links */}
          <p className="text-center text-[13px] text-[#44474D] mt-5 mb-0">
            Don't have an account?{" "}
            <a href="/signup" className="text-midnight font-semibold underline decoration-warm underline-offset-2">Create one free</a>
          </p>

        </div>
      </div>
    </div>
  );
}
