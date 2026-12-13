import { TRIAL_DAYS } from "../shared/pricing";
import {
  users,
  researcherProfiles,
  openalexData,
  researchTopics,
  publications,
  affiliations,
  siteSettings,
  tenants,
  domains,
  themes,
  payments,
  profileSections,
  manualPublications,
  type ManualPublication,
  type InsertManualPublication,
  syncLogs,
  profileAnalytics,
  profileAnalyticsDaily,
  passwordResetTokens,
  type User,
  type UpsertUser,
  type SafeUser,
  type UserRole,
  type ResearcherProfile,
  type InsertResearcherProfile,
  type OpenalexData,
  type InsertOpenalexData,
  type ResearchTopic,
  type InsertResearchTopic,
  type Publication,
  type InsertPublication,
  type Affiliation,
  type InsertAffiliation,
  type SiteSetting,
  type InsertSiteSetting,
  type Tenant,
  type InsertTenant,
  type Domain,
  type InsertDomain,
  type Theme,
  type InsertTheme,
  type Payment,
  type InsertPayment,
  type PaymentStatus,
  type ProfileSection,
  type InsertProfileSection,
  type SyncLog,
  type InsertSyncLog,
  type ProfileAnalytics,
  type InsertProfileAnalytics,
  type ProfileAnalyticsDaily,
  type InsertProfileAnalyticsDaily,
  type PasswordResetToken,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, and, ne, inArray, asc, sql, gte, lte, count, countDistinct } from "drizzle-orm";
import crypto from "crypto";
import { slugifyForSubdomain, validateSubdomain } from "@shared/subdomain";

function generateUUID(): string {
  return crypto.randomUUID();
}

export interface TenantWithDetails extends Tenant {
  domains: Domain[];
  users: SafeUser[];
  profile: ResearcherProfile | null;
}

export interface IStorage {
  // Tenant operations
  getTenant(id: string): Promise<Tenant | undefined>;
  getTenantWithDetails(id: string): Promise<TenantWithDetails | undefined>;
  getAllTenants(): Promise<Tenant[]>;
  createTenant(tenant: InsertTenant): Promise<Tenant>;
  updateTenant(id: string, updates: Partial<Tenant>): Promise<Tenant | undefined>;
  deleteTenant(id: string): Promise<void>;
  updateTenantProfile(tenantId: string, updates: Partial<ResearcherProfile>): Promise<ResearcherProfile | undefined>;

  // Domain operations
  getDomain(id: string): Promise<Domain | undefined>;
  getDomainByHostname(hostname: string): Promise<Domain | undefined>;
  getDomainsByTenant(tenantId: string): Promise<Domain[]>;
  createDomain(domain: InsertDomain): Promise<Domain>;
  updateDomain(id: string, updates: Partial<Domain>): Promise<Domain | undefined>;
  deleteDomain(id: string): Promise<void>;

  // User operations
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUsersByTenant(tenantId: string): Promise<SafeUser[]>;
  createUser(user: UpsertUser): Promise<User>;
  upsertUser(user: UpsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<User>): Promise<User | undefined>;
  deleteUser(id: string): Promise<void>;
  getAllUsers(): Promise<SafeUser[]>;
  getUsersByRole(role: UserRole): Promise<SafeUser[]>;

  // Researcher profile operations
  getResearcherProfileByTenant(tenantId: string): Promise<ResearcherProfile | undefined>;
  getResearcherProfileByOpenalexId(openalexId: string): Promise<ResearcherProfile | undefined>;
  getProfileLinkingOpenalexId(openalexId: string): Promise<ResearcherProfile | undefined>;
  prunePublications(openalexId: string, keepWorkIds: string[]): Promise<number>;
  getManualPublications(profileId: string): Promise<ManualPublication[]>;
  createManualPublication(pub: InsertManualPublication): Promise<ManualPublication>;
  deleteManualPublication(id: string, profileId: string): Promise<boolean>;
  getAllPublicResearcherProfiles(): Promise<ResearcherProfile[]>;
  upsertResearcherProfile(profile: InsertResearcherProfile): Promise<ResearcherProfile>;
  updateResearcherProfile(id: string, updates: Partial<ResearcherProfile>): Promise<ResearcherProfile>;

  // OpenAlex data cache operations
  getOpenalexData(openalexId: string, dataType: string): Promise<OpenalexData | undefined>;
  upsertOpenalexData(data: InsertOpenalexData): Promise<OpenalexData>;

  // Research topics operations
  getResearchTopics(openalexId: string): Promise<ResearchTopic[]>;
  upsertResearchTopics(topics: InsertResearchTopic[]): Promise<void>;

  // Publications operations
  getPublicationById(id: string): Promise<Publication | undefined>;
  getPublications(openalexId: string, limit?: number): Promise<Publication[]>;
  getPublicationsByOpenalexId(openalexId: string): Promise<Publication[]>;
  upsertPublications(publications: InsertPublication[]): Promise<void>;
  updatePublicationFeatured(publicationId: string, isFeatured: boolean): Promise<Publication | undefined>;
  updatePublicationPdf(publicationId: string, pdfUrl: string | null): Promise<Publication | undefined>;

  // Affiliations operations
  getAffiliations(openalexId: string): Promise<Affiliation[]>;
  upsertAffiliations(affiliations: InsertAffiliation[]): Promise<void>;

  // Profile sections operations
  getProfileSectionById(id: string): Promise<ProfileSection | undefined>;
  getProfileSections(profileId: string): Promise<ProfileSection[]>;
  createProfileSection(section: InsertProfileSection): Promise<ProfileSection>;
  updateProfileSection(id: string, updates: Partial<ProfileSection>): Promise<ProfileSection | undefined>;
  deleteProfileSection(id: string): Promise<void>;
  reorderProfileSections(sectionIds: string[]): Promise<void>;

  // Sync logs operations
  getSyncLogs(profileId: string): Promise<SyncLog[]>;
  getAllSyncLogs(limit?: number): Promise<Array<SyncLog & { tenantName: string | null }>>;
  getSyncLogsByTenant(tenantId: string, limit?: number): Promise<SyncLog[]>;
  createSyncLog(log: InsertSyncLog): Promise<SyncLog>;
  updateSyncLog(id: string, updates: Partial<SyncLog>): Promise<SyncLog | undefined>;

  // Site settings operations
  getSetting(key: string): Promise<SiteSetting | undefined>;
  getAllSettings(): Promise<SiteSetting[]>;
  upsertSetting(key: string, value: string): Promise<SiteSetting>;

  // Theme operations
  getTheme(id: string): Promise<Theme | undefined>;
  getThemeByName(name: string): Promise<Theme | undefined>;
  getAllThemes(): Promise<Theme[]>;
  getActiveThemes(): Promise<Theme[]>;
  getDefaultTheme(): Promise<Theme | undefined>;
  createTheme(theme: InsertTheme): Promise<Theme>;
  updateTheme(id: string, updates: Partial<Theme>): Promise<Theme | undefined>;
  deleteTheme(id: string): Promise<void>;
  setDefaultTheme(id: string): Promise<Theme | undefined>;
  bulkApplyThemeToTenants(themeId: string, tenantIds?: string[]): Promise<{ updated: number }>;
  getTenantsWithThemeInfo(): Promise<Array<{ id: string; name: string; currentThemeId: string | null; currentThemeName: string | null }>>;

  // Analytics operations
  trackAnalyticsEvent(event: InsertProfileAnalytics): Promise<ProfileAnalytics>;
  getAnalyticsByOpenalexId(openalexId: string, startDate?: Date, endDate?: Date): Promise<ProfileAnalytics[]>;
  getAnalyticsSummary(openalexId: string, days?: number): Promise<{
    totalViews: number;
    uniqueVisitors: number;
    totalClicks: number;
    totalShares: number;
    totalDownloads: number;
    viewsByDay: Array<{ date: string; views: number; uniqueVisitors: number }>;
    topReferrers: Array<{ referrer: string; count: number }>;
    clicksByTarget: Array<{ target: string; count: number }>;
  }>;
  aggregateDailyAnalytics(openalexId: string, date: string): Promise<void>;
  getAnalyticsSummaryByTenant(tenantId: string, days?: number): Promise<{
    totalViews: number;
    uniqueVisitors: number;
    totalClicks: number;
    totalShares: number;
    totalDownloads: number;
    viewsByDay: Array<{ date: string; views: number; uniqueVisitors: number }>;
    topReferrers: Array<{ referrer: string; count: number }>;
    clicksByTarget: Array<{ target: string; count: number }>;
  } | null>;

  // Payment operations
  createPayment(payment: InsertPayment): Promise<Payment>;
  getPaymentByOrderNumber(orderNumber: string): Promise<Payment | undefined>;
  getAllPayments(): Promise<Payment[]>;
  getPaymentsByEmail(email: string): Promise<Payment[]>;
  getPaymentsByTenant(tenantId: string): Promise<Payment[]>;
  updatePaymentStatus(orderNumber: string, status: PaymentStatus, transactionId?: string): Promise<Payment | undefined>;
  updatePaymentSessionId(orderNumber: string, sessionId: string): Promise<Payment | undefined>;
  provisionTenantFromPayment(paymentId: string): Promise<Tenant | undefined>;

  // Password reset token operations
  createPasswordResetToken(userId: string, token: string, expiresAt: Date): Promise<void>;
  getPasswordResetToken(token: string): Promise<PasswordResetToken | undefined>;
  markPasswordResetTokenUsed(token: string): Promise<void>;

  // Email verification operations
  setEmailVerificationToken(userId: string, token: string, expiresAt: Date): Promise<void>;
  verifyEmailWithToken(token: string): Promise<User | undefined>;

  // Trial tenant provisioning
  createTrialTenant(userId: string, firstName: string, lastName: string, email: string, options?: {
    openalexId?: string;
    affiliation?: string;
    subdomain?: string;
  }): Promise<Tenant>;
  isSubdomainAvailable(subdomain: string): Promise<boolean>;
}

export class DatabaseStorage implements IStorage {
  // Tenant operations
  async getTenant(id: string): Promise<Tenant | undefined> {
    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, id));
    return tenant;
  }

  async getAllTenants(): Promise<Tenant[]> {
    return await db.select().from(tenants).orderBy(desc(tenants.createdAt));
  }

  async createTenant(tenant: InsertTenant): Promise<Tenant> {
    const [result] = await db.insert(tenants).values({
      ...tenant,
      id: generateUUID(),
    }).returning();
    return result;
  }

  async updateTenant(id: string, updates: Partial<Tenant>): Promise<Tenant | undefined> {
    const [result] = await db
      .update(tenants)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(tenants.id, id))
      .returning();
    return result;
  }

  async deleteTenant(id: string): Promise<void> {
    // Delete every table that has a foreign key back to this tenant/profile
    // before the tenant itself — payments, sync_logs, profile_sections, and
    // profile_analytics(_daily) all reference tenants/researcher_profiles with
    // no ON DELETE CASCADE, so leaving any of them out makes this fail with a
    // foreign key violation for any tenant that's ever synced, been viewed, or
    // paid — i.e. almost any real customer, not just fresh empty signups.
    await db.transaction(async (tx: any) => {
      const [profile] = await tx.select().from(researcherProfiles).where(eq(researcherProfiles.tenantId, id));

      if (profile) {
        await tx.delete(profileSections).where(eq(profileSections.profileId, profile.id));
        await tx.delete(manualPublications).where(eq(manualPublications.profileId, profile.id));
        await tx.delete(profileAnalytics).where(eq(profileAnalytics.profileId, profile.id));
        await tx.delete(profileAnalyticsDaily).where(eq(profileAnalyticsDaily.profileId, profile.id));
        await tx.delete(syncLogs).where(eq(syncLogs.profileId, profile.id));

        if (profile.openalexId) {
          await tx.delete(openalexData).where(eq(openalexData.openalexId, profile.openalexId));
          await tx.delete(researchTopics).where(eq(researchTopics.openalexId, profile.openalexId));
          await tx.delete(publications).where(eq(publications.openalexId, profile.openalexId));
          await tx.delete(affiliations).where(eq(affiliations.openalexId, profile.openalexId));
        }
      }

      await tx.delete(syncLogs).where(eq(syncLogs.tenantId, id));
      await tx.delete(payments).where(eq(payments.tenantId, id));
      await tx.delete(domains).where(eq(domains.tenantId, id));
      await tx.delete(users).where(eq(users.tenantId, id));
      await tx.delete(researcherProfiles).where(eq(researcherProfiles.tenantId, id));
      await tx.delete(tenants).where(eq(tenants.id, id));
    });
  }

  async getTenantWithDetails(id: string): Promise<TenantWithDetails | undefined> {
    const tenant = await this.getTenant(id);
    if (!tenant) return undefined;

    const [tenantDomains, tenantUsers, profile] = await Promise.all([
      this.getDomainsByTenant(id),
      this.getUsersByTenant(id),
      this.getResearcherProfileByTenant(id),
    ]);

    return {
      ...tenant,
      domains: tenantDomains,
      users: tenantUsers,
      profile: profile || null,
    };
  }

  async updateTenantProfile(tenantId: string, updates: Partial<ResearcherProfile>): Promise<ResearcherProfile | undefined> {
    let profile = await this.getResearcherProfileByTenant(tenantId);

    if (!profile) {
      const [newProfile] = await db
        .insert(researcherProfiles)
        .values({
          id: generateUUID(),
          tenantId,
          openalexId: updates.openalexId || null,
          displayName: updates.displayName || null,
          title: updates.title || null,
          bio: updates.bio || null,
          profileImageUrl: updates.profileImageUrl || null,
          email: updates.email || null,
          lastSyncedAt: updates.lastSyncedAt ? new Date(updates.lastSyncedAt) : null,
        })
        .returning();
      return newProfile;
    }

    const [updatedProfile] = await db
      .update(researcherProfiles)
      .set({
        ...updates,
        lastSyncedAt: updates.lastSyncedAt ? new Date(updates.lastSyncedAt) : profile.lastSyncedAt,
        updatedAt: new Date(),
      })
      .where(eq(researcherProfiles.tenantId, tenantId))
      .returning();

    return updatedProfile;
  }

  // Domain operations
  async getDomain(id: string): Promise<Domain | undefined> {
    const [domain] = await db.select().from(domains).where(eq(domains.id, id));
    return domain;
  }

  async getDomainByHostname(hostname: string): Promise<Domain | undefined> {
    const [domain] = await db.select().from(domains).where(eq(domains.hostname, hostname.toLowerCase()));
    return domain;
  }

  async getDomainsByTenant(tenantId: string): Promise<Domain[]> {
    return await db.select().from(domains).where(eq(domains.tenantId, tenantId));
  }

  async createDomain(domain: InsertDomain): Promise<Domain> {
    const [result] = await db.insert(domains).values({
      ...domain,
      id: generateUUID(),
      hostname: domain.hostname.toLowerCase(),
    }).returning();
    return result;
  }

  async updateDomain(id: string, updates: Partial<Domain>): Promise<Domain | undefined> {
    const updateData = { ...updates };
    if (updates.hostname) {
      updateData.hostname = updates.hostname.toLowerCase();
    }
    const [result] = await db
      .update(domains)
      .set(updateData)
      .where(eq(domains.id, id))
      .returning();
    return result;
  }

  async deleteDomain(id: string): Promise<void> {
    await db.delete(domains).where(eq(domains.id, id));
  }

  // User operations
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async getUsersByTenant(tenantId: string): Promise<SafeUser[]> {
    const tenantUsers = await db
      .select({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        role: users.role,
        firstName: users.firstName,
        lastName: users.lastName,
        profileImageUrl: users.profileImageUrl,
        isActive: users.isActive,
        emailVerifiedAt: users.emailVerifiedAt,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.tenantId, tenantId))
      .orderBy(desc(users.createdAt));
    return tenantUsers as SafeUser[];
  }

  async createUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values({
        ...userData,
        id: generateUUID(),
      })
      .returning();
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const dataWithId = {
      ...userData,
      id: userData.id || generateUUID(),
    };
    const [user] = await db
      .insert(users)
      .values(dataWithId)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async updateUser(id: string, updates: Partial<User>): Promise<User | undefined> {
    const [user] = await db
      .update(users)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async deleteUser(id: string): Promise<void> {
    await db.delete(users).where(eq(users.id, id));
  }

  async getAllUsers(): Promise<SafeUser[]> {
    const allUsers = await db
      .select({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        role: users.role,
        firstName: users.firstName,
        lastName: users.lastName,
        profileImageUrl: users.profileImageUrl,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    return allUsers as SafeUser[];
  }

  async getUsersByRole(role: UserRole): Promise<SafeUser[]> {
    const roleUsers = await db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        firstName: users.firstName,
        lastName: users.lastName,
        profileImageUrl: users.profileImageUrl,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .where(eq(users.role, role))
      .orderBy(desc(users.createdAt));
    return roleUsers as SafeUser[];
  }

  // Researcher profile operations
  async getResearcherProfileByTenant(tenantId: string): Promise<ResearcherProfile | undefined> {
    const [profile] = await db
      .select()
      .from(researcherProfiles)
      .where(eq(researcherProfiles.tenantId, tenantId));
    return profile;
  }

  async getResearcherProfileByOpenalexId(openalexId: string): Promise<ResearcherProfile | undefined> {
    const [profile] = await db
      .select()
      .from(researcherProfiles)
      .where(eq(researcherProfiles.openalexId, openalexId));
    return profile;
  }

  async getManualPublications(profileId: string): Promise<ManualPublication[]> {
    return db.select().from(manualPublications)
      .where(eq(manualPublications.profileId, profileId))
      .orderBy(desc(manualPublications.publicationYear), desc(manualPublications.createdAt));
  }

  async createManualPublication(pub: InsertManualPublication): Promise<ManualPublication> {
    // Production has no pgcrypto, so gen_random_uuid() defaults don't exist there.
    const [created] = await db.insert(manualPublications).values({ id: generateUUID(), ...pub }).returning();
    return created;
  }

  async deleteManualPublication(id: string, profileId: string): Promise<boolean> {
    const removed = await db.delete(manualPublications)
      .where(and(eq(manualPublications.id, id), eq(manualPublications.profileId, profileId)))
      .returning({ id: manualPublications.id });
    return removed.length > 0;
  }

  // Finds the profile that has merged this author ID in as an extra record.
  async getProfileLinkingOpenalexId(openalexId: string): Promise<ResearcherProfile | undefined> {
    const [profile] = await db
      .select()
      .from(researcherProfiles)
      .where(sql`${researcherProfiles.linkedOpenalexIds} @> ${JSON.stringify([openalexId])}::jsonb`);
    return profile;
  }

  // Removes publications a sync no longer returns (e.g. after unlinking a record).
  async prunePublications(openalexId: string, keepWorkIds: string[]): Promise<number> {
    if (keepWorkIds.length === 0) return 0;
    const removed = await db.delete(publications)
      .where(and(eq(publications.openalexId, openalexId), sql`${publications.workId} NOT IN (${sql.join(keepWorkIds.map((id) => sql`${id}`), sql`, `)})`))
      .returning({ id: publications.id });
    return removed.length;
  }

  async getAllPublicResearcherProfiles(): Promise<ResearcherProfile[]> {
    return await db
      .select()
      .from(researcherProfiles)
      .where(eq(researcherProfiles.isPublic, true))
      .orderBy(desc(researcherProfiles.updatedAt));
  }

  async upsertResearcherProfile(profile: InsertResearcherProfile): Promise<ResearcherProfile> {
    const profileWithId = {
      ...profile,
      id: generateUUID(),
    };
    const [result] = await db
      .insert(researcherProfiles)
      .values(profileWithId)
      .onConflictDoUpdate({
        target: researcherProfiles.openalexId,
        set: {
          ...profile,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result;
  }

  async updateResearcherProfile(id: string, updates: Partial<ResearcherProfile>): Promise<ResearcherProfile> {
    const [result] = await db
      .update(researcherProfiles)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(researcherProfiles.id, id))
      .returning();
    return result;
  }

  // OpenAlex data cache operations
  async getOpenalexData(openalexId: string, dataType: string): Promise<OpenalexData | undefined> {
    const [data] = await db
      .select()
      .from(openalexData)
      .where(and(
        eq(openalexData.openalexId, openalexId),
        eq(openalexData.dataType, dataType)
      ))
      .orderBy(desc(openalexData.lastUpdated))
      .limit(1);
    return data;
  }

  async upsertOpenalexData(data: InsertOpenalexData): Promise<OpenalexData> {
    const [result] = await db
      .insert(openalexData)
      .values({
        ...data,
        id: generateUUID(),
      })
      .onConflictDoUpdate({
        target: [openalexData.openalexId, openalexData.dataType],
        set: {
          data: data.data,
          lastUpdated: new Date(),
        },
      })
      .returning();
    return result;
  }

  // Research topics operations
  async getResearchTopics(openalexId: string): Promise<ResearchTopic[]> {
    return await db
      .select()
      .from(researchTopics)
      .where(eq(researchTopics.openalexId, openalexId))
      .orderBy(desc(researchTopics.count));
  }

  async upsertResearchTopics(topics: InsertResearchTopic[]): Promise<void> {
    if (topics.length === 0) return;

    await db.transaction(async (tx: any) => {
      // Delete existing topics for this researcher
      await tx
        .delete(researchTopics)
        .where(eq(researchTopics.openalexId, topics[0].openalexId));

      // Insert new topics with generated IDs
      const topicsWithIds = topics.map(topic => ({
        ...topic,
        id: generateUUID(),
      }));
      await tx.insert(researchTopics).values(topicsWithIds);
    });
  }

  // Publications operations
  async getPublications(openalexId: string, limit?: number): Promise<Publication[]> {
    const query = db
      .select()
      .from(publications)
      .where(eq(publications.openalexId, openalexId))
      .orderBy(desc(publications.publicationYear), desc(publications.citationCount));

    // Only apply limit if explicitly provided
    if (limit !== undefined) {
      return await query.limit(limit);
    }

    return await query;
  }

  async getPublicationById(id: string): Promise<Publication | undefined> {
    const [result] = await db
      .select()
      .from(publications)
      .where(eq(publications.id, id));
    return result;
  }

  async getPublicationsByOpenalexId(openalexId: string): Promise<Publication[]> {
    return await db
      .select()
      .from(publications)
      .where(eq(publications.openalexId, openalexId))
      .orderBy(desc(publications.publicationYear), desc(publications.citationCount));
  }

  async upsertPublications(pubs: InsertPublication[]): Promise<void> {
    if (pubs.length === 0) return;

    // Insert new publications with generated IDs
    const pubsWithIds = pubs.map(pub => ({
      ...pub,
      id: generateUUID(),
    }));

    // H2: Preserve user-curated data (isFeatured, pdfUrl) across syncs
    // Phase 3: Optimize bulk merge by leveraging Drizzle 'ON CONFLICT DO UPDATE'
    // This allows the Postgres engine to handle preservation without allocating NodeJS memory mapping.
    await db.insert(publications)
      .values(pubsWithIds)
      .onConflictDoUpdate({
        target: [publications.openalexId, publications.workId],
        set: {
          title: sql`EXCLUDED.title`,
          authorNames: sql`EXCLUDED.author_names`,
          journal: sql`EXCLUDED.journal`,
          publicationYear: sql`EXCLUDED.publication_year`,
          citationCount: sql`EXCLUDED.citation_count`,
          topics: sql`EXCLUDED.topics`,
          doi: sql`EXCLUDED.doi`,
          isOpenAccess: sql`EXCLUDED.is_open_access`,
          publicationType: sql`EXCLUDED.publication_type`,
          isReviewArticle: sql`EXCLUDED.is_review_article`,
          // Note: isFeatured and pdfUrl are DELIBERATELY omitted from the SET list,
          // so if the row exists, the curated feature data is safely preserved!
        }
      });
  }

  async updatePublicationFeatured(publicationId: string, isFeatured: boolean): Promise<Publication | undefined> {
    const [result] = await db
      .update(publications)
      .set({ isFeatured })
      .where(eq(publications.id, publicationId))
      .returning();
    return result;
  }

  async updatePublicationPdf(publicationId: string, pdfUrl: string | null): Promise<Publication | undefined> {
    const [result] = await db
      .update(publications)
      .set({ pdfUrl })
      .where(eq(publications.id, publicationId))
      .returning();
    return result;
  }

  // Affiliations operations
  async getAffiliations(openalexId: string): Promise<Affiliation[]> {
    return await db
      .select()
      .from(affiliations)
      .where(eq(affiliations.openalexId, openalexId))
      .orderBy(desc(affiliations.startYear));
  }

  async upsertAffiliations(affs: InsertAffiliation[]): Promise<void> {
    if (affs.length === 0) return;

    await db.transaction(async (tx: any) => {
      // Delete existing affiliations for this researcher
      await tx
        .delete(affiliations)
        .where(eq(affiliations.openalexId, affs[0].openalexId));

      // Insert new affiliations with generated IDs
      const affsWithIds = affs.map(aff => ({
        ...aff,
        id: generateUUID(),
      }));
      await tx.insert(affiliations).values(affsWithIds);
    });
  }

  // Profile sections operations
  async getProfileSectionById(id: string): Promise<ProfileSection | undefined> {
    const [result] = await db
      .select()
      .from(profileSections)
      .where(eq(profileSections.id, id));
    return result;
  }

  async getProfileSections(profileId: string): Promise<ProfileSection[]> {
    return await db
      .select()
      .from(profileSections)
      .where(eq(profileSections.profileId, profileId))
      .orderBy(asc(profileSections.sortOrder));
  }

  async createProfileSection(section: InsertProfileSection): Promise<ProfileSection> {
    const [result] = await db
      .insert(profileSections)
      .values({
        ...section,
        id: generateUUID(),
      })
      .returning();
    return result;
  }

  async updateProfileSection(id: string, updates: Partial<ProfileSection>): Promise<ProfileSection | undefined> {
    const [result] = await db
      .update(profileSections)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(profileSections.id, id))
      .returning();
    return result;
  }

  async deleteProfileSection(id: string): Promise<void> {
    await db.delete(profileSections).where(eq(profileSections.id, id));
  }

  async reorderProfileSections(sectionIds: string[]): Promise<void> {
    await db.transaction(async (tx: any) => {
      for (let i = 0; i < sectionIds.length; i++) {
        await tx
          .update(profileSections)
          .set({ sortOrder: i, updatedAt: new Date() })
          .where(eq(profileSections.id, sectionIds[i]));
      }
    });
  }

  // Sync logs operations
  async getSyncLogs(profileId: string): Promise<SyncLog[]> {
    return await db
      .select()
      .from(syncLogs)
      .where(eq(syncLogs.profileId, profileId))
      .orderBy(desc(syncLogs.startedAt))
      .limit(50);
  }

  async getAllSyncLogs(limit: number = 50): Promise<Array<SyncLog & { tenantName: string | null }>> {
    const rows = await db
      .select({
        id: syncLogs.id,
        tenantId: syncLogs.tenantId,
        profileId: syncLogs.profileId,
        syncType: syncLogs.syncType,
        status: syncLogs.status,
        itemsProcessed: syncLogs.itemsProcessed,
        itemsTotal: syncLogs.itemsTotal,
        errorMessage: syncLogs.errorMessage,
        startedAt: syncLogs.startedAt,
        completedAt: syncLogs.completedAt,
        tenantName: tenants.name,
      })
      .from(syncLogs)
      .leftJoin(tenants, eq(syncLogs.tenantId, tenants.id))
      .orderBy(desc(syncLogs.startedAt))
      .limit(limit);
    return rows as Array<SyncLog & { tenantName: string | null }>;
  }

  async getSyncLogsByTenant(tenantId: string, limit: number = 20): Promise<SyncLog[]> {
    return await db
      .select()
      .from(syncLogs)
      .where(eq(syncLogs.tenantId, tenantId))
      .orderBy(desc(syncLogs.startedAt))
      .limit(limit);
  }

  async createSyncLog(log: InsertSyncLog): Promise<SyncLog> {
    const [result] = await db
      .insert(syncLogs)
      .values({
        ...log,
        id: generateUUID(),
      })
      .returning();
    return result;
  }

  async updateSyncLog(id: string, updates: Partial<SyncLog>): Promise<SyncLog | undefined> {
    const [result] = await db
      .update(syncLogs)
      .set(updates)
      .where(eq(syncLogs.id, id))
      .returning();
    return result;
  }

  // Site settings operations
  async getSetting(key: string): Promise<SiteSetting | undefined> {
    const [setting] = await db
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.settingKey, key));
    return setting;
  }

  async getAllSettings(): Promise<SiteSetting[]> {
    return await db.select().from(siteSettings);
  }

  async upsertSetting(key: string, value: string): Promise<SiteSetting> {
    const [setting] = await db
      .insert(siteSettings)
      .values({ id: generateUUID(), settingKey: key, settingValue: value })
      .onConflictDoUpdate({
        target: siteSettings.settingKey,
        set: {
          settingValue: value,
          updatedAt: new Date(),
        },
      })
      .returning();
    return setting;
  }

  // Theme operations
  async getTheme(id: string): Promise<Theme | undefined> {
    const [theme] = await db.select().from(themes).where(eq(themes.id, id));
    return theme;
  }

  async getThemeByName(name: string): Promise<Theme | undefined> {
    const [theme] = await db.select().from(themes).where(eq(themes.name, name));
    return theme;
  }

  async getAllThemes(): Promise<Theme[]> {
    return await db.select().from(themes).orderBy(themes.sortOrder, themes.name);
  }

  async getActiveThemes(): Promise<Theme[]> {
    return await db
      .select()
      .from(themes)
      .where(eq(themes.isActive, true))
      .orderBy(themes.sortOrder, themes.name);
  }

  async getDefaultTheme(): Promise<Theme | undefined> {
    const [theme] = await db
      .select()
      .from(themes)
      .where(and(eq(themes.isDefault, true), eq(themes.isActive, true)));
    return theme;
  }

  async createTheme(theme: InsertTheme): Promise<Theme> {
    const [result] = await db
      .insert(themes)
      .values({
        ...theme,
        id: generateUUID(),
      })
      .returning();
    return result;
  }

  async updateTheme(id: string, updates: Partial<Theme>): Promise<Theme | undefined> {
    const [result] = await db
      .update(themes)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(themes.id, id))
      .returning();
    return result;
  }

  async deleteTheme(id: string): Promise<void> {
    await db.delete(themes).where(eq(themes.id, id));
  }

  async setDefaultTheme(id: string): Promise<Theme | undefined> {
    // H5: Use transaction to prevent race condition between unset and set
    const [result] = await db.transaction(async (tx: any) => {
      // First, unset any existing default theme
      await tx.update(themes).set({ isDefault: false }).where(eq(themes.isDefault, true));
      // Then set the new default
      return await tx
        .update(themes)
        .set({ isDefault: true, updatedAt: new Date() })
        .where(eq(themes.id, id))
        .returning();
    });
    return result;
  }

  async bulkApplyThemeToTenants(themeId: string, tenantIds?: string[]): Promise<{ updated: number }> {
    let query = db
      .update(tenants)
      .set({ selectedThemeId: themeId, updatedAt: new Date() });

    if (tenantIds && tenantIds.length > 0) {
      query = query.where(inArray(tenants.id, tenantIds)) as typeof query;
    }

    const result = await query;
    return { updated: (result as any).rowCount || 0 };
  }

  async getTenantsWithThemeInfo(): Promise<Array<{ id: string; name: string; currentThemeId: string | null; currentThemeName: string | null }>> {
    const results = await db
      .select({
        id: tenants.id,
        name: tenants.name,
        currentThemeId: tenants.selectedThemeId,
        currentThemeName: themes.name,
      })
      .from(tenants)
      .leftJoin(themes, eq(tenants.selectedThemeId, themes.id))
      .orderBy(tenants.name);

    return results;
  }

  // Payment operations
  async createPayment(payment: InsertPayment): Promise<Payment> {
    const [result] = await db.insert(payments).values({
      ...payment,
      id: generateUUID(),
    }).returning();
    return result;
  }

  async getPaymentByOrderNumber(orderNumber: string): Promise<Payment | undefined> {
    const [payment] = await db.select().from(payments).where(eq(payments.orderNumber, orderNumber));
    return payment;
  }

  async getPaymentsByEmail(email: string): Promise<Payment[]> {
    return await db.select().from(payments).where(eq(payments.customerEmail, email)).orderBy(desc(payments.createdAt));
  }

  async getPaymentsByTenant(tenantId: string): Promise<Payment[]> {
    return await db.select().from(payments).where(eq(payments.tenantId, tenantId)).orderBy(desc(payments.createdAt));
  }

  // ─── Password reset tokens ──────────────────────────────────────────────────

  async createPasswordResetToken(userId: string, token: string, expiresAt: Date): Promise<void> {
    await db.insert(passwordResetTokens).values({ userId, token, expiresAt });
  }

  async getPasswordResetToken(token: string): Promise<PasswordResetToken | undefined> {
    const [row] = await db.select().from(passwordResetTokens).where(eq(passwordResetTokens.token, token));
    return row;
  }

  async markPasswordResetTokenUsed(token: string): Promise<void> {
    await db.update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.token, token));
  }

  // ─── Email verification ──────────────────────────────────────────────────────

  async setEmailVerificationToken(userId: string, token: string, expiresAt: Date): Promise<void> {
    await db.update(users)
      .set({ emailVerificationToken: token, emailVerificationExpiresAt: expiresAt })
      .where(eq(users.id, userId));
  }

  async verifyEmailWithToken(token: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.emailVerificationToken, token));
    if (!user) return undefined;
    if (!user.emailVerificationExpiresAt || new Date() > user.emailVerificationExpiresAt) return undefined;

    const [updated] = await db.update(users)
      .set({
        emailVerifiedAt: new Date(),
        emailVerificationToken: null,
        emailVerificationExpiresAt: null,
      })
      .where(eq(users.id, user.id))
      .returning();
    return updated;
  }

  async isSubdomainAvailable(subdomain: string): Promise<boolean> {
    if (validateSubdomain(subdomain)) return false;
    return !(await this.getDomainByHostname(`${subdomain}.scholar.name`));
  }

  // Picks the researcher's chosen address when it's free, otherwise the
  // cleanest free version of their name (jane-smith, jane-smith-2, ...), and
  // only falls back to a random suffix when nothing readable is left.
  private async pickSubdomain(firstName: string, lastName: string, requested?: string): Promise<string> {
    if (requested && await this.isSubdomainAvailable(requested)) return requested;
    const base = slugifyForSubdomain(`${firstName} ${lastName}`).slice(0, 34).replace(/-+$/g, "");
    if (base && !validateSubdomain(base)) {
      if (await this.isSubdomainAvailable(base)) return base;
      for (let n = 2; n <= 9; n++) {
        const candidate = `${base}-${n}`;
        if (await this.isSubdomainAvailable(candidate)) return candidate;
      }
    }
    return `${base && base.length >= 3 ? base : "scholar"}-${crypto.randomBytes(3).toString("hex")}`;
  }

  async createTrialTenant(userId: string, firstName: string, lastName: string, email: string, options?: {
    openalexId?: string;
    affiliation?: string;
    subdomain?: string;
  }): Promise<Tenant> {
    const subdomain = await this.pickSubdomain(firstName, lastName, options?.subdomain);

    const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

    const tenant = await this.createTenant({
      name: `${firstName} ${lastName}`.trim(),
      plan: "free",
      status: "active",
      syncFrequency: "monthly",
      contactEmail: email,
      trialEndsAt,
    } as InsertTenant);

    await this.createDomain({
      tenantId: tenant.id,
      hostname: `${subdomain}.scholar.name`,
      isPrimary: true,
      isSubdomain: true,
    });

    await this.updateTenantProfile(tenant.id, {
      tenantId: tenant.id,
      displayName: `${firstName} ${lastName}`.trim(),
      openalexId: options?.openalexId,
      currentAffiliation: options?.affiliation,
      email,
      isPublic: true,
    });

    await this.updateUser(userId, { tenantId: tenant.id });

    return tenant;
  }

  async updatePaymentStatus(orderNumber: string, status: PaymentStatus, transactionId?: string): Promise<Payment | undefined> {
    const updates: Partial<Payment> = { status };
    if (transactionId) {
      updates.montyPayTransactionId = transactionId;
    }
    if (status === 'completed') {
      updates.completedAt = new Date();
    }
    const [result] = await db
      .update(payments)
      .set(updates)
      .where(eq(payments.orderNumber, orderNumber))
      .returning();
    return result;
  }

  async updatePaymentSessionId(orderNumber: string, sessionId: string): Promise<Payment | undefined> {
    const [result] = await db
      .update(payments)
      .set({ montyPaySessionId: sessionId })
      .where(eq(payments.orderNumber, orderNumber))
      .returning();
    return result;
  }

  async provisionTenantFromPayment(paymentId: string): Promise<Tenant | undefined> {
    const [payment] = await db.select().from(payments).where(eq(payments.id, paymentId));
    if (!payment || payment.status !== 'completed') return undefined;
    const metadata = payment.metadata as { openalexId?: string; affiliation?: string } | null;

    // If a user with this email already exists, upgrade their existing trial tenant
    const existingUser = await this.getUserByEmail(payment.customerEmail);
    if (existingUser?.tenantId) {
      const subscriptionEnd = new Date();
      if (payment.billingPeriod === 'yearly') {
        subscriptionEnd.setFullYear(subscriptionEnd.getFullYear() + 1);
      } else {
        subscriptionEnd.setMonth(subscriptionEnd.getMonth() + 1);
      }
      const updatedTenant = await this.updateTenant(existingUser.tenantId, {
        plan: payment.plan as 'starter' | 'professional',
        status: 'active',
        subscriptionStartDate: new Date(),
        subscriptionEndDate: subscriptionEnd,
        trialEndsAt: null,
      });
      if (metadata?.openalexId) {
        const currentProfile = await this.getResearcherProfileByTenant(existingUser.tenantId);
        if (currentProfile?.openalexId !== metadata.openalexId) {
          // A different author than the one already reviewed — needs review again.
          await this.updateTenant(existingUser.tenantId, { claimApprovedAt: null });
        }
        await this.updateTenantProfile(existingUser.tenantId, {
          openalexId: metadata.openalexId,
          currentAffiliation: metadata.affiliation,
          email: payment.customerEmail,
        });
      }
      await db.update(payments).set({ tenantId: existingUser.tenantId }).where(eq(payments.id, paymentId));
      return updatedTenant;
    }

    // No existing tenant — create a fresh one from payment
    const [payerFirst, ...payerRest] = payment.customerName.trim().split(/\s+/);
    const subdomain = await this.pickSubdomain(payerFirst || '', payerRest.join(' '));

    const subscriptionEnd = new Date();
    if (payment.billingPeriod === 'yearly') {
      subscriptionEnd.setFullYear(subscriptionEnd.getFullYear() + 1);
    } else {
      subscriptionEnd.setMonth(subscriptionEnd.getMonth() + 1);
    }

    const tenant = await this.createTenant({
      name: payment.customerName,
      plan: payment.plan as 'starter' | 'professional' | 'institution',
      status: 'active',
      syncFrequency: 'monthly',
      contactEmail: payment.customerEmail,
      subscriptionStartDate: new Date(),
      subscriptionEndDate: subscriptionEnd,
    });

    await db.update(payments).set({ tenantId: tenant.id }).where(eq(payments.id, paymentId));

    await this.createDomain({
      tenantId: tenant.id,
      hostname: `${subdomain}.scholar.name`,
      isPrimary: true,
      isSubdomain: true,
    });

    await this.updateTenantProfile(tenant.id, {
      tenantId: tenant.id,
      displayName: payment.customerName,
      openalexId: metadata?.openalexId,
      currentAffiliation: metadata?.affiliation,
      email: payment.customerEmail,
      isPublic: true,
    });

    // Link the tenant to the existing user account if one matches the payment email
    if (existingUser) {
      await this.updateUser(existingUser.id, { tenantId: tenant.id });
    }

    return tenant;
  }

  async getAllPayments(): Promise<Payment[]> {
    return await db.select().from(payments).orderBy(desc(payments.createdAt));
  }

  // Analytics operations
  async trackAnalyticsEvent(event: InsertProfileAnalytics): Promise<ProfileAnalytics> {
    const [result] = await db.insert(profileAnalytics).values({
      ...event,
      id: generateUUID(),
    }).returning();
    return result;
  }

  async getAnalyticsByOpenalexId(openalexId: string, startDate?: Date, endDate?: Date): Promise<ProfileAnalytics[]> {
    const conditions = [eq(profileAnalytics.openalexId, openalexId)];
    if (startDate) conditions.push(gte(profileAnalytics.createdAt, startDate));
    if (endDate) conditions.push(lte(profileAnalytics.createdAt, endDate));

    return await db.select().from(profileAnalytics)
      .where(and(...conditions))
      .orderBy(desc(profileAnalytics.createdAt));
  }

  async getAnalyticsSummary(openalexId: string, days: number = 30): Promise<{
    totalViews: number;
    uniqueVisitors: number;
    totalClicks: number;
    totalShares: number;
    totalDownloads: number;
    viewsByDay: Array<{ date: string; views: number; uniqueVisitors: number }>;
    topReferrers: Array<{ referrer: string; count: number }>;
    clicksByTarget: Array<{ target: string; count: number }>;
  }> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const events = await this.getAnalyticsByOpenalexId(openalexId, startDate);

    // Calculate totals
    const totalViews = events.filter(e => e.eventType === 'view').length;
    const uniqueVisitors = new Set(events.filter(e => e.eventType === 'view').map(e => e.visitorId)).size;
    const totalClicks = events.filter(e => e.eventType === 'click').length;
    const totalShares = events.filter(e => e.eventType === 'share').length;
    const totalDownloads = events.filter(e => e.eventType === 'download').length;

    // Group views by day
    const viewsByDayMap = new Map<string, { views: number; visitors: Set<string> }>();
    events.filter(e => e.eventType === 'view').forEach(e => {
      const date = e.createdAt ? new Date(e.createdAt).toISOString().split('T')[0] : '';
      if (!viewsByDayMap.has(date)) {
        viewsByDayMap.set(date, { views: 0, visitors: new Set() });
      }
      const day = viewsByDayMap.get(date)!;
      day.views++;
      if (e.visitorId) day.visitors.add(e.visitorId);
    });

    const viewsByDay = Array.from(viewsByDayMap.entries())
      .map(([date, data]) => ({ date, views: data.views, uniqueVisitors: data.visitors.size }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Top referrers
    const referrerMap = new Map<string, number>();
    events.filter(e => e.referrer).forEach(e => {
      const ref = e.referrer || 'Direct';
      referrerMap.set(ref, (referrerMap.get(ref) || 0) + 1);
    });
    const topReferrers = Array.from(referrerMap.entries())
      .map(([referrer, count]) => ({ referrer, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Clicks by target
    const clickMap = new Map<string, number>();
    events.filter(e => e.eventType === 'click' && e.eventTarget).forEach(e => {
      const target = e.eventTarget || 'unknown';
      clickMap.set(target, (clickMap.get(target) || 0) + 1);
    });
    const clicksByTarget = Array.from(clickMap.entries())
      .map(([target, count]) => ({ target, count }))
      .sort((a, b) => b.count - a.count);

    return {
      totalViews,
      uniqueVisitors,
      totalClicks,
      totalShares,
      totalDownloads,
      viewsByDay,
      topReferrers,
      clicksByTarget,
    };
  }

  async aggregateDailyAnalytics(openalexId: string, date: string): Promise<void> {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const events = await this.getAnalyticsByOpenalexId(openalexId, startOfDay, endOfDay);

    const views = events.filter(e => e.eventType === 'view').length;
    const uniqueVisitors = new Set(events.filter(e => e.eventType === 'view').map(e => e.visitorId)).size;
    const clicks = events.filter(e => e.eventType === 'click').length;
    const shares = events.filter(e => e.eventType === 'share').length;
    const downloads = events.filter(e => e.eventType === 'download').length;

    // Get profileId from first event if exists
    const profileId = events[0]?.profileId || null;

    await db.insert(profileAnalyticsDaily).values({
      id: generateUUID(),
      profileId,
      openalexId,
      date,
      views,
      uniqueVisitors,
      clicks,
      shares,
      downloads,
    }).onConflictDoUpdate({
      target: [profileAnalyticsDaily.openalexId, profileAnalyticsDaily.date],
      set: { views, uniqueVisitors, clicks, shares, downloads },
    });
  }

  async getAnalyticsSummaryByTenant(tenantId: string, days: number = 30) {
    const profile = await this.getResearcherProfileByTenant(tenantId);
    if (!profile?.openalexId) return null;
    return this.getAnalyticsSummary(profile.openalexId, days);
  }
}

// In-memory fallback storage for development when DATABASE_URL is not configured.
// This allows running the dev server for UI previews without a database.
class MemoryStorage {
  // Minimal methods used by the public routes. Other methods return safe defaults.
  async getResearcherProfileByOpenalexId(_openalexId: string) {
    return undefined;
  }

  async getProfileLinkingOpenalexId(_openalexId: string) {
    return undefined;
  }

  async getManualPublications(_profileId: string) { return []; }
  async createManualPublication(_pub: any) { return {} as any; }
  async deleteManualPublication(_id: string, _profileId: string) { return false; }

  async prunePublications(_openalexId: string, _keepWorkIds: string[]) {
    return 0;
  }

  async getResearcherProfileByTenant(_tenantId: string) {
    return undefined;
  }

  async getAllPublicResearcherProfiles() {
    return [];
  }

  async upsertResearcherProfile(_profile: any) {
    return {} as any;
  }

  async updateResearcherProfile(_id: string, _updates: any) {
    return {} as any;
  }

  async getOpenalexData(_openalexId: string, _dataType: string) {
    return undefined;
  }

  async upsertOpenalexData(_data: any) {
    return {} as any;
  }

  async getResearchTopics(_openalexId: string) {
    return [];
  }

  async upsertResearchTopics(_topics: any[]) {
    return;
  }

  async getPublications(_openalexId: string, _limit?: number) {
    return [];
  }

  async getPublicationById(_id: string) {
    return undefined;
  }

  async getPublicationsByOpenalexId(_openalexId: string) {
    return [];
  }

  async upsertPublications(_publications: any[]) {
    return;
  }

  async updatePublicationFeatured(_publicationId: string, _isFeatured: boolean) {
    return undefined;
  }

  async updatePublicationPdf(_publicationId: string, _pdfUrl: string | null) {
    return undefined;
  }

  async getAffiliations(_openalexId: string) {
    return [];
  }

  async upsertAffiliations(_affiliations: any[]) {
    return;
  }

  async getProfileSectionById(_id: string) {
    return undefined;
  }

  async getProfileSections(_profileId: string) {
    return [];
  }

  async createProfileSection(_section: any) {
    return {} as any;
  }

  async updateProfileSection(_id: string, _updates: any) {
    return undefined;
  }

  async deleteProfileSection(_id: string) {
    return;
  }

  async reorderProfileSections(_sectionIds: string[]) {
    return;
  }

  async getSyncLogs(_profileId: string) {
    return [];
  }

  async getAllSyncLogs(_limit?: number) {
    return [];
  }

  async getSyncLogsByTenant(_tenantId: string, _limit?: number) {
    return [];
  }

  async createSyncLog(_log: any) {
    return { id: 'dev-sync-log' } as any;
  }

  async updateSyncLog(_id: string, _updates: any) {
    return undefined;
  }

  // Tenant and user helper stubs
  async getTenantWithDetails(_id: string) { return undefined; }
  async getTenant(_id: string) { return undefined; }
  async getDomain(_id: string) { return undefined; }
  async getDomainByHostname(_hostname: string) { return undefined; }
  async getDomainsByTenant(_tenantId: string) { return []; }
  async createDomain(_domain: any) { return {} as any; }
  async updateDomain(_id: string, _updates: any) { return undefined; }
  async deleteDomain(_id: string) { return; }
  async getUser(_id: string) { return undefined; }
  async getUserByEmail(_email: string) { return undefined; }
  async getUsersByTenant(_tenantId: string) { return []; }
  async createUser(_user: any) { return {} as any; }
  async upsertUser(_user: any) { return {} as any; }
  async updateUser(_id: string, _updates: any) { return undefined; }
  async deleteUser(_id: string) { return; }
  async getAllUsers() { return []; }
  async getUsersByRole(_role: any) { return []; }

  // No-op mutations
  async updateTenantProfile(_tenantId: string, updates: any): Promise<any> {
    return {
      id: 'dev-tenant',
      displayName: updates.displayName || null,
      title: updates.title || null,
      bio: updates.bio || null,
      profileImageUrl: updates.profileImageUrl || null,
      openalexId: updates.openalexId || null,
      isPublic: false,
      lastSyncedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  // Generic safe defaults for other calls
  async getAllTenants() { return []; }
  async createTenant(_t: any) { return {} as any; }
  async updateTenant(_id: string, _u: any) { return undefined; }
  async deleteTenant(_id: string) { return; }
  async getAllSettings() { return []; }
  async getSetting(_key: string) { return undefined; }
  async upsertSetting(_k: string, _v: string) { return {} as any; }
  async getTheme(_id: string) { return undefined; }
  async getThemeByName(_name: string) { return undefined; }
  async getAllThemes() { return []; }
  async getActiveThemes() { return []; }
  async getDefaultTheme() { return undefined; }
  async createTheme(_theme: any) { return {} as any; }
  async updateTheme(_id: string, _updates: any) { return undefined; }
  async deleteTheme(_id: string) { return; }
  async setDefaultTheme(_id: string) { return undefined; }
  async bulkApplyThemeToTenants(_themeId: string, _tenantIds?: string[]) { return { updated: 0 }; }
  async getTenantsWithThemeInfo() { return []; }
  async getPaymentsByEmail(_email: string) { return []; }
  async getPaymentsByTenant(_tenantId: string) { return []; }
  async getAllPayments() { return []; }
  async createPayment(_payment: any) { return {} as any; }
  async getPaymentByOrderNumber(_orderNumber: string) { return undefined; }
  async updatePaymentStatus(_orderNumber: string, _status: any, _transactionId?: string) { return undefined; }
  async updatePaymentSessionId(_orderNumber: string, _sessionId: string) { return undefined; }
  async provisionTenantFromPayment(_paymentId: string) { return undefined; }
  async trackAnalyticsEvent(_event: any) { return {} as any; }
  async getAnalyticsByOpenalexId(_openalexId: string, _startDate?: Date, _endDate?: Date) { return []; }
  async getAnalyticsSummary(_openalexId: string, _days?: number) {
    return {
      totalViews: 0,
      uniqueVisitors: 0,
      totalClicks: 0,
      totalShares: 0,
      totalDownloads: 0,
      viewsByDay: [],
      topReferrers: [],
      clicksByTarget: [],
    };
  }
  async aggregateDailyAnalytics(_openalexId: string, _date: string) { return; }
  async getAnalyticsSummaryByTenant(_tenantId: string, _days?: number) { return null; }
  async createPasswordResetToken(_userId: string, _token: string, _expiresAt: Date) { return; }
  async getPasswordResetToken(_token: string) { return undefined; }
  async markPasswordResetTokenUsed(_token: string) { return; }
  async setEmailVerificationToken(_userId: string, _token: string, _expiresAt: Date) { return; }
  async verifyEmailWithToken(_token: string) { return undefined; }
  async createTrialTenant(_userId: string, _firstName: string, _lastName: string, _email: string) { return {} as any; }
  async isSubdomainAvailable(_subdomain: string) { return true; }
}

export const storage: IStorage = process.env.DATABASE_URL ? new DatabaseStorage() : new MemoryStorage();
