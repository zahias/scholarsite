import { sql } from 'drizzle-orm';
import {
  jsonb,
  pgTable,
  timestamp,
  varchar,
  integer,
  text,
  boolean,
  date,
  unique,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Note: Session table is managed by connect-pg-simple, not Drizzle
// See server/index.ts for session configuration

// Plan types for pricing tiers — canonical list; every Zod enum for tenant
// plan (create/update tenant, client form) should derive from this array so
// the three call sites can't drift apart. "free" is the plan every trial
// signup gets (see storage.ts createTrialTenant) and must stay valid here —
// omitting it previously broke editing any field on a trial tenant, since
// the update schema rejected the tenant's own current plan value.
export const TENANT_PLANS = ['free', 'starter', 'professional', 'institution'] as const;
export type PlanType = typeof TENANT_PLANS[number];

// Tenant status — canonical list backing both the Zod enum and the
// transition-validation logic in server/tenantLifecycle.ts.
export const TENANT_STATUSES = ['active', 'suspended', 'cancelled', 'pending'] as const;
export type TenantStatus = typeof TENANT_STATUSES[number];

// Tenants table - each paying customer
export const tenants = pgTable("tenants", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(), // Display name for the tenant/site
  plan: varchar("plan").$type<PlanType>().default('starter').notNull(),
  status: varchar("status").$type<TenantStatus>().default('pending').notNull(),
  // Billing info
  subscriptionStartDate: timestamp("subscription_start_date"),
  subscriptionEndDate: timestamp("subscription_end_date"),
  // Sync settings based on plan
  lastSyncAt: timestamp("last_sync_at"),
  syncFrequency: varchar("sync_frequency").default('monthly'),
  // Branding
  primaryColor: varchar("primary_color").default('#0B1F3A'),
  accentColor: varchar("accent_color").default('#F2994A'),
  logoUrl: varchar("logo_url"),
  selectedThemeId: varchar("selected_theme_id"), // Reference to themes table
  // Trial
  trialEndsAt: timestamp("trial_ends_at"),
  // Ownership: a self-serve signup can name any OpenAlex author, so the public
  // site stays offline until an admin approves the claim (null = not approved).
  claimApprovedAt: timestamp("claim_approved_at"),
  // Contact
  contactEmail: varchar("contact_email"),
  notes: text("notes"), // Admin notes about this tenant
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Domains table - map custom domains to tenants
export const domains = pgTable("domains", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").references(() => tenants.id).notNull(),
  hostname: varchar("hostname").unique().notNull(), // e.g., "dr-smith.com" or "smith.scholarsite.com"
  isPrimary: boolean("is_primary").default(false).notNull(), // Primary domain for this tenant
  isSubdomain: boolean("is_subdomain").default(false).notNull(), // true if *.scholarsite.com
  sslStatus: varchar("ssl_status").default('pending'), // pending, active, failed
  verifiedAt: timestamp("verified_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

// User roles
export type UserRole = 'admin' | 'researcher';

// User storage table for authentication
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").references(() => tenants.id), // null for platform admins
  email: varchar("email").unique().notNull(),
  passwordHash: varchar("password_hash").notNull(),
  role: varchar("role").$type<UserRole>().default('researcher').notNull(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  isActive: boolean("is_active").default(true).notNull(),
  emailVerifiedAt: timestamp("email_verified_at"),
  emailVerificationToken: varchar("email_verification_token", { length: 64 }),
  emailVerificationExpiresAt: timestamp("email_verification_expires_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Password reset tokens
export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: varchar("token", { length: 64 }).unique().notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;

// Researcher profiles table
export const researcherProfiles = pgTable("researcher_profiles", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").references(() => tenants.id).notNull(),
  openalexId: varchar("openalex_id").unique(),
  // Extra OpenAlex author records merged into this profile (OpenAlex sometimes
  // splits one person across several IDs). Works are fetched for all of them.
  linkedOpenalexIds: jsonb("linked_openalex_ids").$type<string[]>(),
  displayName: text("display_name"),
  title: text("title"),
  bio: text("bio"),
  profileImageUrl: varchar("profile_image_url"),
  cvUrl: varchar("cv_url"),
  // Current affiliation fields (manually entered)
  currentAffiliation: text("current_affiliation"),
  currentPosition: text("current_position"),
  currentAffiliationUrl: varchar("current_affiliation_url"),
  currentAffiliationStartDate: date("current_affiliation_start_date"),
  email: varchar("email"), // Contact email for the researcher
  // Social/Academic profile links
  orcidUrl: varchar("orcid_url"),
  googleScholarUrl: varchar("google_scholar_url"),
  researchGateUrl: varchar("research_gate_url"),
  linkedinUrl: varchar("linkedin_url"),
  websiteUrl: varchar("website_url"),
  twitterUrl: varchar("twitter_url"),
  selectedThemeId: varchar("selected_theme_id"), // Reference to themes table
  isPublic: boolean("is_public").default(true),
  lastSyncedAt: timestamp("last_synced_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// OpenAlex researcher data cache
export const openalexData = pgTable("openalex_data", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  openalexId: varchar("openalex_id").notNull(),
  dataType: varchar("data_type").notNull(), // 'researcher', 'works', 'topics'
  data: jsonb("data").notNull(),
  lastUpdated: timestamp("last_updated").defaultNow(),
}, (table) => ({
  uniqueOpenalexDataType: unique().on(table.openalexId, table.dataType),
}));

// Research topics cache
export const researchTopics = pgTable("research_topics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  openalexId: varchar("openalex_id").notNull(),
  topicId: varchar("topic_id").notNull(),
  displayName: text("display_name").notNull(),
  count: integer("count").notNull(),
  subfield: text("subfield"),
  field: text("field"),
  domain: text("domain"),
  value: varchar("value"), // topic share value
});

// Publications the researcher added themselves (by DOI or by hand), for work
// OpenAlex doesn't have yet or for researchers who aren't in OpenAlex at all.
export const manualPublications = pgTable("manual_publications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  profileId: varchar("profile_id").references(() => researcherProfiles.id).notNull(),
  title: text("title").notNull(),
  authorNames: text("author_names"),
  journal: text("journal"),
  publicationYear: integer("publication_year"),
  doi: varchar("doi"),
  url: varchar("url"),
  publicationType: varchar("publication_type"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type ManualPublication = typeof manualPublications.$inferSelect;
export type InsertManualPublication = typeof manualPublications.$inferInsert;

// Publications cache
export const publications = pgTable("publications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  openalexId: varchar("openalex_id").notNull(),
  workId: varchar("work_id").notNull(),
  title: text("title").notNull(),
  authorNames: text("author_names"),
  journal: text("journal"),
  publicationYear: integer("publication_year"),
  citationCount: integer("citation_count").default(0),
  topics: jsonb("topics"), // array of topic tags
  doi: varchar("doi"),
  isOpenAccess: boolean("is_open_access").default(false),
  publicationType: varchar("publication_type"), // article, book-chapter, etc.
  isReviewArticle: boolean("is_review_article").default(false),
  isFeatured: boolean("is_featured").default(false), // Highlighted publications shown prominently
  pdfUrl: varchar("pdf_url"), // URL to uploaded PDF file
}, (table) => ({
  uniqueOpenalexWork: unique().on(table.openalexId, table.workId),
}));

// Affiliations cache
export const affiliations = pgTable("affiliations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  openalexId: varchar("openalex_id").notNull(),
  institutionId: varchar("institution_id").notNull(),
  institutionName: text("institution_name").notNull(),
  institutionType: varchar("institution_type"),
  countryCode: varchar("country_code"),
  years: jsonb("years"), // array of years
  startYear: integer("start_year"),
  endYear: integer("end_year"),
});

// Profile sections - custom content sections for researcher profiles
export const profileSections = pgTable("profile_sections", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  profileId: varchar("profile_id").references(() => researcherProfiles.id).notNull(),
  title: varchar("title").notNull(), // Section heading
  content: text("content").notNull(), // Rich text / markdown content
  sectionType: varchar("section_type").default('custom').notNull(), // 'bio', 'research_interests', 'awards', 'custom'
  sortOrder: integer("sort_order").default(0).notNull(),
  isVisible: boolean("is_visible").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type InsertProfileSection = typeof profileSections.$inferInsert;
export type ProfileSection = typeof profileSections.$inferSelect;

export const insertProfileSectionSchema = createInsertSchema(profileSections).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const updateProfileSectionSchema = insertProfileSectionSchema.partial().extend({
  id: z.string(),
});

// Sync logs - track OpenAlex sync history
export const syncLogs = pgTable("sync_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").references(() => tenants.id),
  profileId: varchar("profile_id").references(() => researcherProfiles.id),
  syncType: varchar("sync_type").notNull(), // 'full', 'publications', 'topics', 'affiliations'
  status: varchar("status").notNull(), // 'pending', 'in_progress', 'completed', 'failed'
  itemsProcessed: integer("items_processed").default(0),
  itemsTotal: integer("items_total"),
  errorMessage: text("error_message"),
  startedAt: timestamp("started_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

export type InsertSyncLog = typeof syncLogs.$inferInsert;
export type SyncLog = typeof syncLogs.$inferSelect;

// Profile analytics - track views, clicks, shares
export const profileAnalytics = pgTable("profile_analytics", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  profileId: varchar("profile_id").references(() => researcherProfiles.id),
  openalexId: varchar("openalex_id").notNull(),
  eventType: varchar("event_type").notNull(), // 'view', 'click', 'share', 'download'
  eventTarget: varchar("event_target"), // 'publication', 'cv', 'linkedin', 'email', etc.
  visitorId: varchar("visitor_id"), // Anonymous visitor tracking
  referrer: varchar("referrer"),
  userAgent: varchar("user_agent"),
  country: varchar("country"),
  city: varchar("city"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type InsertProfileAnalytics = typeof profileAnalytics.$inferInsert;
export type ProfileAnalytics = typeof profileAnalytics.$inferSelect;

// Daily analytics aggregates for faster queries
export const profileAnalyticsDaily = pgTable("profile_analytics_daily", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  profileId: varchar("profile_id").references(() => researcherProfiles.id),
  openalexId: varchar("openalex_id").notNull(),
  date: date("date").notNull(),
  views: integer("views").default(0),
  uniqueVisitors: integer("unique_visitors").default(0),
  clicks: integer("clicks").default(0),
  shares: integer("shares").default(0),
  downloads: integer("downloads").default(0),
}, (table) => ({
  uniqueProfileDate: unique().on(table.openalexId, table.date),
}));

export type InsertProfileAnalyticsDaily = typeof profileAnalyticsDaily.$inferInsert;
export type ProfileAnalyticsDaily = typeof profileAnalyticsDaily.$inferSelect;

// Tenant types
export type InsertTenant = typeof tenants.$inferInsert;
export type Tenant = typeof tenants.$inferSelect;

// Domain types
export type InsertDomain = typeof domains.$inferInsert;
export type Domain = typeof domains.$inferSelect;

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Auth schemas
export const registerUserSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  openalexId: z.string().optional(),
  affiliation: z.string().optional(),
  subdomain: z.string().trim().toLowerCase().optional(),
});

export const loginUserSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8, "Password must be at least 8 characters"),
});

export type RegisterUserInput = z.infer<typeof registerUserSchema>;
export type LoginUserInput = z.infer<typeof loginUserSchema>;

// Safe user type (without password hash)
export type SafeUser = Omit<User, 'passwordHash'>;

export type InsertResearcherProfile = typeof researcherProfiles.$inferInsert;
export type ResearcherProfile = typeof researcherProfiles.$inferSelect;

export type InsertOpenalexData = typeof openalexData.$inferInsert;
export type OpenalexData = typeof openalexData.$inferSelect;

export type InsertResearchTopic = typeof researchTopics.$inferInsert;
export type ResearchTopic = typeof researchTopics.$inferSelect;

export type InsertPublication = typeof publications.$inferInsert;
export type Publication = typeof publications.$inferSelect;

export type InsertAffiliation = typeof affiliations.$inferInsert;
export type Affiliation = typeof affiliations.$inferSelect;

// Site settings table for theme and configuration
export const siteSettings = pgTable("site_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  settingKey: varchar("setting_key").unique().notNull(), // e.g., 'theme', 'contact_email', 'platform_name'
  settingValue: text("setting_value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type InsertSiteSetting = typeof siteSettings.$inferInsert;
export type SiteSetting = typeof siteSettings.$inferSelect;

// Theme configuration type
export type ThemeConfig = {
  colors: {
    primary: string;       // Main brand color
    primaryDark: string;   // Darker variant for gradients
    accent: string;        // Accent/highlight color
    background: string;    // Page background
    surface: string;       // Card/section backgrounds
    text: string;          // Primary text color
    textMuted: string;     // Secondary text color
  };
  typography?: {
    headingFont?: string;
    bodyFont?: string;
  };
};

export const themeConfigSchema = z.object({
  colors: z.object({
    primary: z.string().min(1),
    primaryDark: z.string().min(1),
    accent: z.string().min(1),
    background: z.string().min(1),
    surface: z.string().min(1),
    text: z.string().min(1),
    textMuted: z.string().min(1),
  }),
  typography: z.object({
    headingFont: z.string().min(1).optional(),
    bodyFont: z.string().min(1).optional(),
  }).optional(),
});

// Themes table - predefined color themes for researcher profiles
export const themes = pgTable("themes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull().unique(),
  description: text("description"),
  config: jsonb("config").$type<ThemeConfig>().notNull(),
  previewImageUrl: varchar("preview_image_url"),
  isActive: boolean("is_active").default(true).notNull(),
  isDefault: boolean("is_default").default(false).notNull(),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type InsertTheme = typeof themes.$inferInsert;
export type Theme = typeof themes.$inferSelect;

export const insertThemeSchema = createInsertSchema(themes).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  name: z.string().min(1),
  config: themeConfigSchema,
});

export const updateThemeSchema = insertThemeSchema.partial().extend({
  id: z.string(),
});

export const insertResearcherProfileSchema = createInsertSchema(researcherProfiles).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  linkedOpenalexIds: true,
}).extend({
  openalexId: z.string().transform((val) => {
    // Ensure OpenAlex ID is properly formatted with capital A
    const trimmed = val.trim();
    if (trimmed.toLowerCase().startsWith('a') && !trimmed.startsWith('A')) {
      return 'A' + trimmed.slice(1);
    }
    return trimmed.startsWith('A') ? trimmed : `A${trimmed}`;
  }).refine((val) => /^A\d+$/.test(val), {
    message: "OpenAlex ID must start with 'A' followed by numbers (e.g., A5056485484)"
  }),
  currentAffiliationStartDate: z.string().transform((val) => {
    // Transform empty strings to null for date fields to prevent DB errors
    return val === '' ? null : val;
  }).nullable()
});

export const updateResearcherProfileSchema = insertResearcherProfileSchema.partial().extend({
  id: z.string(),
});

// Tenant schemas
export const insertTenantSchema = createInsertSchema(tenants).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const updateTenantSchema = insertTenantSchema.partial().extend({
  id: z.string(),
});

// Domain schemas
export const insertDomainSchema = createInsertSchema(domains).omit({
  id: true,
  createdAt: true,
});

export const updateDomainSchema = insertDomainSchema.partial().extend({
  id: z.string(),
});

// Payment status types
export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded' | 'cancelled';

// Payments table - track all payment transactions
export const payments = pgTable("payments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").references(() => tenants.id),
  orderNumber: varchar("order_number").unique().notNull(),
  amount: varchar("amount").notNull(),
  currency: varchar("currency").default('USD').notNull(),
  status: varchar("status").$type<PaymentStatus>().default('pending').notNull(),
  plan: varchar("plan").$type<PlanType>().notNull(),
  billingPeriod: varchar("billing_period").default('monthly').notNull(),
  customerEmail: varchar("customer_email").notNull(),
  customerName: varchar("customer_name").notNull(),
  montyPaySessionId: varchar("montypay_session_id"),
  montyPayTransactionId: varchar("montypay_transaction_id"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  completedAt: timestamp("completed_at"),
});

export type InsertPayment = typeof payments.$inferInsert;
export type Payment = typeof payments.$inferSelect;

export const insertPaymentSchema = createInsertSchema(payments).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

// Checkout session request schema
export const checkoutSessionSchema = z.object({
  plan: z.enum(['starter', 'pro']),
  billingPeriod: z.enum(['monthly', 'yearly']),
  customerName: z.string().min(1, "Name is required"),
  customerEmail: z.string().email("Valid email is required"),
  openalexId: z.string().optional(),
});
