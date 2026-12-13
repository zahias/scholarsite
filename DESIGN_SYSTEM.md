# Scholar.name Design System

> Every element must justify its existence. Remove clutter, unify the inconsistent, elevate the essential.

---

## Brand

| Property | Value | Notes |
|----------|-------|-------|
| **Name** | Scholar.name | Capital S, period, lowercase n. Never "ScholarName" or "scholar.name" in UI |
| **Tagline** | Your research, one link, always up to date | Landing hero |
| **Domain** | scholar.name | Subdomains: `yourname.scholar.name` |

---

## Color Palette

### Theme Tokens (CSS Custom Properties)

Colors are applied via `--theme-*` variables on `:root`, managed by `ThemeContext.tsx`.

| Token | Default | Usage |
|-------|---------|-------|
| `--theme-midnight` | `#0B1F3A` | Midnight Blue — primary headers, navigation, key CTAs |
| `--theme-oxford` | `#142850` | Oxford Blue — secondary navy logic |
| `--theme-platinum` | `#E4E9F7` | Platinum — subtle borders, inactive backgrounds |
| `--theme-sage` | `#7AA874` | Sage Green — positive metrics, open access labels |
| `--theme-warm` | `#F2994A` | Warm Accent — primary CTAs, interactive highlights |
| `--theme-primary` | `#1e3a5f` | Navy — fallback/legacy, prefer midnight |
| `--theme-accent` | `#c9a227` | Gold — fallback/legacy, prefer warm accent |
| `--theme-background` | `#fafbfc` | Page background |
| `--theme-surface` | `#ffffff` | Card/container backgrounds |
| `--theme-text` | `#1a1a2e` | Body text |
| `--theme-text-secondary` | `#64748b` | Muted/secondary text |
| `--theme-border` | `#e2e8f0` | Borders and dividers |

### No glass, glow or lift

Users told us the site "looks like it was made by an AI". These patterns were the main reason and are retired:

- Glassmorphism (`backdrop-blur`, translucent white cards), except on sticky nav bars and chart tooltips
- Hover lift (`hover:-translate-y-*`, growing shadows, `scale()` on hover). Hover changes colour or underline only
- Gradient or glow backgrounds, blurred colour blobs, grid textures, pulsing dots
- Animated counters. Numbers show their real value immediately
- Tracked-caps "eyebrow" labels above headings, and headings that end in a full stop
- Centred icon-in-a-tinted-square card grids. Use plain text columns with a top rule
- Invented example people or numbers. Show real, consented data or nothing
- Claims nobody can check ("Secure & private", "SSL Secured", "trusted by leading institutions")

The full plan is the Claude Doc "scholar.name: from AI-generic to agency-grade".

### v2 redesign: flag, tokens, tests

- **Flag:** the new design is built behind `<html data-design="v2">` (`client/src/lib/designFlag.ts`). Off by default. Visit any page with `?design=v2` to turn it on for yourself (cookie), `?design=v1` to turn it off. Build with `VITE_DESIGN_V2=1` to turn it on for everyone.
- **Tokens:** `client/src/styles/tokens-v2.css`, scoped to `[data-design="v2"]`. New v2 styles must be scoped the same way until launch.
- **Fonts:** self-hosted via `@fontsource-variable` (imported in `main.tsx`), all subsets including Latin Extended for names with diacritics. No Google Fonts requests.
- **Visual tests:** `npm run build:light && npm run test:visual`. Baselines live in `tests/visual/__screenshots__`. A redesign change behind the flag must leave them passing; update them (`npx playwright test --update-snapshots`) only for an intended v1 change.
- **Share image:** `client/public/og-image.png` (1200×630). Marketing pages get their title, description and share image from `shared/marketingMeta.ts`, rendered on the server.

### Retired Colors — Do NOT Use

| Old Value | Replacement |
|-----------|-------------|
| `#1a3a5c` | `var(--theme-midnight)` with opacity |
| Standard Tailwinds | Must replace standard generic blues/ambers with the specialized tokens above. |

### Dark Mode Rule

Never use raw Tailwind color classes without a `dark:` variant:

```
❌  bg-blue-50
✅  bg-blue-50 dark:bg-blue-950/30
```

---

## Typography

| Role | Font | Weight | Size Range |
|------|------|--------|------------|
| UI text | Inter | 400, 500, 600, 700 | System scale |
| Publication titles | Newsreader | 600 | `text-lg` |
| Headings | Inter | 700 | `text-xl` → `text-4xl` |
| Body | Inter | 400 | `text-sm` → `text-base` |
| Captions | Inter | 500 | `text-xs` |

Fonts are self-hosted via `@fontsource-variable` packages imported in `client/src/main.tsx`. The active display serif is `Newsreader`; do not introduce a second serif without approval.

---

## Spacing

| Context | Value | Tailwind |
|---------|-------|----------|
| Section padding | 48px vertical | `py-12` |
| Section padding (compact) | 24–32px | `py-6 md:py-8` |
| Card padding | 16–24px | `p-4 md:p-6` |
| Grid gap | 16–24px | `gap-4 md:gap-6` |
| Base unit | 4px | Tailwind default |

---

## Layout Containers

| Use Case | Width | Class |
|----------|-------|-------|
| Landing hero, nav, footer | 72rem | `max-w-6xl` |
| Profile content, charts | 80rem | `max-w-7xl` |
| Text-heavy pages (legal, about) | 56rem | `max-w-4xl` |
| Auth forms (login, signup) | 28rem | `max-w-md` |

---

## Component Patterns

### Loading States

Use `<Skeleton />` from shadcn/ui for all data-loading components. Never use standalone spinner icons for page-level loading.

### Empty States

Plain block with:
- Title (`text-lg font-semibold`)
- Description (`text-muted-foreground text-sm`)
- Optional action button

### Icons

- **UI icons**: Lucide React (`lucide-react`)
- **Social icons**: `react-icons/si` for ORCID, Google Scholar, ResearchGate
- **Never**: Font Awesome class names (`fas fa-*`)

### Collapsible Sections

- Component: `CollapsibleSection.tsx`
- Animation: CSS grid `grid-template-rows: 0fr → 1fr` (no `max-height` hacks)
- Heading: `<h2>` wraps `<button>` (WAI-ARIA disclosure pattern)
- Default: open on desktop, collapsed on mobile

### Buttons

| Type | Class/Variant | Usage |
|------|--------------|-------|
| Primary CTA | `.btn-premium` | Hero, signup |
| Secondary | `variant="outline"` | Supporting actions |
| Ghost | `variant="ghost"` | Nav, back links |

### Route Shells

Use shared shell classes for repeated page types. Do not hand-roll new page backgrounds or auth cards.

| Surface | Class | Usage |
|---------|-------|-------|
| Auth page background | `.auth-page-shell` | Login, signup, password reset, researcher login |
| Auth content centering | `.auth-center` | Centers form/card surfaces |
| Auth card | `.auth-card` | Primary form container |
| Auth mark | `.auth-mark` | Brand/icon mark above auth headings |
| Admin auth background | `.admin-auth-page` | Admin-only login shell |
| Admin auth card | `.admin-auth-card` | Dark admin login card |
| Empty state panel | `.empty-state-panel` | No data, missing profile, empty lists |
| Empty state icon | `.empty-state-icon` | Lucide icon container for empty states |
| Brand nudge | `.scholar-nudge` | Low-priority contextual guidance banner |
| Public page shell | `.public-page` + `.public-main` | Marketing/content pages |
| Public masthead | `.public-masthead` + `.public-masthead-inner` | Top hero for public subpages |
| Public typography | `.public-eyebrow`, `.public-title`, `.public-copy` | Public masthead hierarchy |
| Public section | `.public-section` | Standard content band after masthead |
| Public containers | `.public-container-sm/md/lg` | Reusable page widths |
| Public cards | `.public-card`, `.public-subtle-card` | Standard content/pricing/editorial cards |
| Public CTA band | `.public-cta-band` + `.public-cta-content` | Dark CTA bands |
| Pricing card | `.plan-card`, `.plan-card-featured`, `.plan-badge` | Pricing plan cards |

### Chat Visibility

`ChatWidget` is routed through `RouteScopedChatWidget` in `client/src/App.tsx`.

Hide chat on high-focus or support-intent surfaces: auth pages, password pages, admin login, checkout, contact, and public researcher profile routes. Show chat on marketing/content pages where it supports discovery without competing with the primary form action.

---

## Motion

| Property | Value |
|----------|-------|
| Transition duration | 200ms (default), 300ms (expand/collapse) |
| Easing | `ease-in-out` |
| Reduced motion | Respect `prefers-reduced-motion` for all animations |
| Hover | Colour or underline only; never move or scale an element |

---

## Navigation

### Desktop Profile Nav (Navigation.tsx)

4 items: **Overview** · **Impact** · **Research** · **Publications**

### Mobile Bottom Nav (MobileBottomNav.tsx)

Same 4 items, same labels. Labels must always match between desktop and mobile.

### GlobalNav Modes

| Mode | Appearance | Use |
|------|-----------|-----|
| `landing` | Dark premium nav | Public pages |
| `app` | White with border | Dashboard |
| `auth` | White, minimal + "← Back to Home" | Login, signup |

---

## Mobile Stacking Order (bottom-up)

| Z-index | Element | Visibility |
|---------|---------|------------|
| z-50 | `MobileBottomNav` | Always on profile pages |
| z-40 | Claim CTA banner | Preview mode only, above nav |
| z-40 | `ThemeSwitcher` | Floating button, right side |

---

## Security

- **No `dangerouslySetInnerHTML`** for user content. Use safe text parsing (regex split + React elements).
- Sanitize all user-supplied strings before rendering.

---

## File Conventions

| Pattern | Example |
|---------|---------|
| Pages | `client/src/pages/LoginPage.tsx` — PascalCase + "Page" suffix |
| Components | `client/src/components/GlobalNav.tsx` — PascalCase |
| Hooks | `client/src/hooks/useRealtimeUpdates.ts` — camelCase, "use" prefix |
| Context | `client/src/context/ThemeContext.tsx` — PascalCase + "Context" suffix |

---

## Deployment Constraints

- **Hosting**: A2 Shared Hosting, Node 18.20.8
- **Cannot run `npm install`** — pthread limits on shared hosting
- **Build**: `npm run build` locally → `git push` → GitHub Actions auto-deploy
- **Bundle**: `esbuild --packages=external` — `node_modules` frozen on server
- **No new packages** without explicit approval and manual server upload
