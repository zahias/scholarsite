import Wordmark from "@/components/Wordmark";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { LogIn, Menu, X } from "lucide-react";
import { useState, useRef } from "react";

interface GlobalNavProps {
  mode?: "landing" | "app" | "auth"; // landing: public site, app: authenticated app, auth: login/signup
  hideLogin?: boolean;
  hideSignup?: boolean;
}

export default function GlobalNav({
  mode = "landing",
  hideLogin = false,
  hideSignup = false,
}: GlobalNavProps) {
  const toggle = useRef<HTMLButtonElement>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = () => {
    window.scrollTo(0, 0);
    setMobileOpen(false);
  };

  // Landing site nav
  if (mode === "landing") {
    return (
      <>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <nav onKeyDown={event => {
        if (event.key === "Escape" && mobileOpen) {
          setMobileOpen(false);
          toggle.current?.focus();
        }
      }} className="sticky top-0 z-50 bg-[#faf8f1] border-b border-[#c9c7bc] text-[#102841]" aria-label="Main navigation">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            {/* Logo */}
            <Link href="/" onClick={handleNavClick} className="flex items-center cursor-pointer" data-testid="link-logo">
                <Wordmark />
            </Link>

            {/* Desktop Navigation */}
            <div className="hidden lg:flex items-center gap-5">
              <Link href="/demo" onClick={handleNavClick} className="text-sm text-on-surface-variant hover:text-primary-container font-medium transition-colors" data-testid="link-demo">
                Example portfolio
              </Link>
              <Link href="/pricing" onClick={handleNavClick} className="text-sm text-on-surface-variant hover:text-primary-container font-medium transition-colors" data-testid="link-pricing">
                Pricing
              </Link>
              <Link href="/features" onClick={handleNavClick} className="text-sm text-on-surface-variant hover:text-primary-container font-medium transition-colors" data-testid="link-features">
                How it works
              </Link>


              {!hideLogin && (
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="text-on-surface-variant hover:text-primary-container hover:bg-primary-container/5"
                  data-testid="link-login"
                >
                  <Link href="/login" onClick={handleNavClick}>
                    <LogIn className="w-3.5 h-3.5 mr-1" />
                    Log in
                  </Link>
                </Button>
              )}

              {!hideSignup && (
                <Button asChild variant="primary-cta" size="sm" data-testid="button-get-started-nav">
                  <Link href="/signup" onClick={handleNavClick}>Start free trial</Link>
                </Button>
              )}
            </div>

            {/* Mobile Menu Button */}
            <button
              className="lg:hidden text-on-surface-variant hover:text-primary-container"
              onClick={() => setMobileOpen(!mobileOpen)}
              ref={toggle} aria-label="Toggle menu"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-menu"
            >
              {mobileOpen ? (
                <X className="w-6 h-6" />
              ) : (
                <Menu className="w-6 h-6" />
              )}
            </button>
          </div>

          {/* Mobile Navigation */}
          <div id="mobile-nav-menu" hidden={!mobileOpen} className="lg:hidden pb-4 space-y-2 border-t">
              <Link href="/demo" onClick={handleNavClick} className="block py-2 text-sm text-on-surface-variant hover:text-primary-container font-medium transition-colors">
                Example portfolio
              </Link>
              <Link href="/pricing" onClick={handleNavClick} className="block py-2 text-sm text-on-surface-variant hover:text-primary-container font-medium transition-colors">
                Pricing
              </Link>
              <Link href="/features" onClick={handleNavClick} className="block py-2 text-sm text-on-surface-variant hover:text-primary-container font-medium transition-colors">
                How it works
              </Link>

              {!hideLogin && (
                <Button asChild variant="ghost" className="w-full justify-start text-on-surface-variant hover:text-primary-container">
                  <Link href="/login" onClick={handleNavClick}>Log in</Link>
                </Button>
              )}
              {!hideSignup && (
                <Button asChild variant="primary-cta" className="w-full">
                  <Link href="/signup" onClick={handleNavClick}>Start free trial</Link>
                </Button>
              )}
          </div>
        </div>
      </nav>
      </>
    );
  }

  // App authenticated nav (minimal)
  if (mode === "app") {
    return (
      <nav className="sticky top-0 z-40 glass-nav" aria-label="App navigation">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-14">
            <Link href="/dashboard" onClick={handleNavClick} className="flex items-center cursor-pointer" data-testid="link-app-logo">
                <Wordmark />
            </Link>
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="sm" className="text-on-surface-variant hover:text-primary-container">
                <Link href="/dashboard" onClick={handleNavClick}>Dashboard</Link>
              </Button>
            </div>
          </div>
        </div>
      </nav>
    );
  }

  // Auth pages nav (minimal)
  if (mode === "auth") {
    return (
      <nav className="sticky top-0 z-40 glass-nav" aria-label="Authentication navigation">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-14">
            <Link href="/" onClick={handleNavClick} className="flex items-center cursor-pointer" data-testid="link-auth-logo">
                <Wordmark />
            </Link>
            <Button asChild variant="ghost" size="sm" className="text-on-surface-variant hover:text-primary-container">
              <Link href="/" onClick={handleNavClick}>← Back to Home</Link>
            </Button>
          </div>
        </div>
      </nav>
    );
  }

  return null;
}
