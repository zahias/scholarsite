import { Router } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { isAuthenticated, sendAdminAlertEmail } from "./auth";
import { validateSubdomain } from "@shared/subdomain";
import { lookupDoi, manualToPublication, normalizeDoi } from "./manualPublications";
import multer from "multer";
import { Client as ObjectStorageClient } from "@replit/object-storage";
import { storage } from "./storage";
import { OpenAlexService } from "./services/openalexApi";
import type { NextFunction, Request, Response } from "express";
import path from "path";
import fs from "fs/promises";
import { getTenantAccessMessage, getTenantAccessState, tenantHasServiceAccess } from "./billing";

const router = Router();
const openalexService = new OpenAlexService();

async function requireResearcherServiceAccess(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user?.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const tenant = await storage.getTenant(user.tenantId);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    const accessState = getTenantAccessState(tenant);
    if (!tenantHasServiceAccess(tenant)) {
      return res.status(402).json({
        message: getTenantAccessMessage(accessState),
        accessState,
        upgradeUrl: "/checkout?plan=starter&billing=monthly",
      });
    }

    next();
  } catch (error) {
    console.error("Error checking researcher service access:", error);
    res.status(500).json({ message: "Failed to check account status" });
  }
}

// Local file storage helper for when object storage is not configured
async function saveFileLocally(filename: string, buffer: Buffer): Promise<string> {
  const publicDir = path.join(process.cwd(), 'public');
  const fullPath = path.join(publicDir, filename);
  const dir = path.dirname(fullPath);

  await fs.mkdir(dir, { recursive: true });
  // 'wx' = O_CREAT | O_EXCL: refuses to write if anything (file or symlink) already
  // exists at this path, closing the TOCTOU window between mkdir and writeFile where
  // an attacker could plant a symlink. Every caller includes a Date.now() timestamp
  // in the filename, so a genuine collision here would be anomalous, not routine.
  await fs.writeFile(fullPath, buffer, { flag: 'wx' });

  return `/${filename}`;
}

async function deleteFileLocally(filename: string): Promise<void> {
  const publicDir = path.join(process.cwd(), 'public');
  const fullPath = path.join(publicDir, filename);
  try {
    await fs.unlink(fullPath);
  } catch (e) {
    // File may not exist, ignore
  }
}

// Only cleans up files this server actually wrote to the local /uploads
// directory (saveFileLocally's return shape). Object-storage URLs
// (/public-objects/...) and any externally-hosted URL are left alone.
async function deleteLocalFileFromUrl(url: string | null | undefined): Promise<void> {
  if (!url || !url.startsWith('/uploads/')) return;
  await deleteFileLocally(url.slice(1));
}

// Explicit whitelist — do not accept image/svg+xml: an uploaded SVG is served
// back to browsers and can carry inline <script>, making "any image/* mimetype"
// a stored-XSS vector.
const IMAGE_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
  fileFilter: (_req, file, cb) => {
    if (Object.prototype.hasOwnProperty.call(IMAGE_MIME_EXTENSIONS, file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, WEBP, and GIF images are allowed'));
    }
  },
});

router.get("/my-tenant", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    let user = await storage.getUser(userId);
    if (!user) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    // Self-healing: if tenantId is missing, check whether a completed payment with
    // the user's email already provisioned a tenant and link them back together.
    if (!user.tenantId) {
      const userPayments = await storage.getPaymentsByEmail(user.email);
      const completedWithTenant = userPayments.find(
        (p) => p.status === "completed" && p.tenantId
      );
      if (completedWithTenant?.tenantId) {
        await storage.updateUser(user.id, { tenantId: completedWithTenant.tenantId });
        const refreshed = await storage.getUser(userId);
        if (!refreshed) {
          return res.status(404).json({ message: "User no longer exists" });
        }
        user = refreshed;
      }
    }

    if (!user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const tenant = await storage.getTenantWithDetails(user.tenantId);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    const accessState = getTenantAccessState(tenant);
    res.json({
      tenant: {
        ...tenant,
        accessState,
        accessMessage: getTenantAccessMessage(accessState),
        hasServiceAccess: tenantHasServiceAccess(tenant),
        claimApproved: !!tenant.claimApprovedAt,
      },
    });
  } catch (error: unknown) {
    console.error("Error getting tenant:", error);
    res.status(500).json({ message: "Failed to get tenant" });
  }
});

router.use((req: Request, _res: Response, next: NextFunction) => {
  if (/^\/[^/]+\/(data|export-bibliography)$/.test(req.path)) {
    return next("router");
  }
  next();
});

router.use(isAuthenticated, requireResearcherServiceAccess);

// Zod's .url() requires a scheme, but users naturally type "harvard.edu" or
// "www.harvard.edu" without one — prepend https:// before validating so a
// bare domain is accepted instead of rejected as an "invalid url".
function normalizeUrlInput(val: unknown): unknown {
  if (typeof val !== "string") return val;
  const trimmed = val.trim();
  if (trimmed === "" || /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

const updateProfileSchema = z.object({
  openalexId: z.string().optional(),
  displayName: z.string().nullable().optional(),
  title: z.string().nullable().optional(),
  currentPosition: z.string().nullable().optional(),
  currentAffiliation: z.string().nullable().optional(),
  // .url()/.email() reject "" outright, but the dashboard form sends "" for
  // any field the user leaves blank — allow empty string through alongside
  // a validly-formatted value, same as every other optional field here.
  currentAffiliationUrl: z.preprocess(normalizeUrlInput, z.union([z.string().url(), z.literal("")]).nullable().optional()),
  email: z.union([z.string().email(), z.literal("")]).nullable().optional(),
  bio: z.string().nullable().optional(),
  customCss: z.string().nullable().optional(),
  socialLinks: z.record(z.string()).nullable().optional(),
  featuredWorks: z.array(z.string()).nullable().optional(),
  orcidUrl: z.preprocess(normalizeUrlInput, z.union([z.string().url(), z.literal("")]).nullable().optional()),
  googleScholarUrl: z.preprocess(normalizeUrlInput, z.union([z.string().url(), z.literal("")]).nullable().optional()),
  researchGateUrl: z.preprocess(normalizeUrlInput, z.union([z.string().url(), z.literal("")]).nullable().optional()),
  linkedinUrl: z.preprocess(normalizeUrlInput, z.union([z.string().url(), z.literal("")]).nullable().optional()),
  websiteUrl: z.preprocess(normalizeUrlInput, z.union([z.string().url(), z.literal("")]).nullable().optional()),
  twitterUrl: z.preprocess(normalizeUrlInput, z.union([z.string().url(), z.literal("")]).nullable().optional()),
  // Phase 1 additions
  isPublic: z.boolean().optional(),
  cvUrl: z.string().nullable().optional(),
  selectedThemeId: z.string().nullable().optional(),
});

router.patch("/profile", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const validation = updateProfileSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        message: "Validation error",
        errors: validation.error.errors
      });
    }

    const updates = validation.data;
    const existingProfile = await storage.getResearcherProfileByTenant(user.tenantId);
    const openalexIdChanged = updates.openalexId !== undefined
      && (updates.openalexId || null) !== (existingProfile?.openalexId || null);

    if (openalexIdChanged && updates.openalexId) {
      const claimedElsewhere = await storage.getResearcherProfileByOpenalexId(updates.openalexId);
      if (claimedElsewhere && claimedElsewhere.tenantId && claimedElsewhere.tenantId !== user.tenantId) {
        return res.status(409).json({ message: "This researcher profile is already claimed by another account." });
      }
    }

    const profile = await storage.updateTenantProfile(user.tenantId, updates);

    // Approval covers one specific OpenAlex author; pointing the site at a
    // different author sends it back for ownership review.
    if (openalexIdChanged) {
      await storage.updateTenant(user.tenantId, { claimApprovedAt: null });
    }

    res.json({ profile, claimReviewRequired: openalexIdChanged });
  } catch (error: unknown) {
    console.error("Error updating profile:", error);
    res.status(500).json({ message: "Failed to update profile" });
  }
});

const linkedIdsSchema = z.object({
  ids: z.array(z.string().trim()).max(5, "You can link up to 5 extra records."),
});

// OpenAlex sometimes splits one person into several author records. Let the
// researcher merge extra records into their profile; works from all of them
// are shown together after the next sync.
router.put("/linked-openalex-ids", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const user = await storage.getUser(req.session.userId!);
    if (!user?.tenantId) {
      return res.status(404).json({ message: "No portfolio found for this account" });
    }
    const profile = await storage.getResearcherProfileByTenant(user.tenantId);
    if (!profile?.openalexId) {
      return res.status(400).json({ message: "Connect your main OpenAlex profile first." });
    }
    const { ids: rawIds } = linkedIdsSchema.parse(req.body);
    const ids: string[] = [];
    for (const raw of rawIds) {
      const match = raw.match(/(A\d{4,15})\s*$/i);
      if (!match) {
        return res.status(400).json({ message: `"${raw}" isn't an OpenAlex author ID (it looks like A5012345678).` });
      }
      const id = match[1].toUpperCase();
      if (id === profile.openalexId || ids.includes(id)) continue;
      const owner = await storage.getResearcherProfileByOpenalexId(id);
      const linker = await storage.getProfileLinkingOpenalexId(id);
      if ((owner && owner.tenantId !== user.tenantId) || (linker && linker.tenantId !== user.tenantId)) {
        return res.status(409).json({ message: `${id} already belongs to another Scholar.name portfolio.` });
      }
      ids.push(id);
    }

    // Each new record must exist in OpenAlex.
    const previous = profile.linkedOpenalexIds ?? [];
    const added = ids.filter((id) => !previous.includes(id));
    const addedNames: string[] = [];
    for (const id of added) {
      try {
        const author = await openalexService.getResearcher(id);
        addedNames.push(`${author.display_name} (${id}, ${author.works_count} works)`);
      } catch {
        return res.status(400).json({ message: `${id} wasn't found in OpenAlex.` });
      }
    }

    await storage.updateTenantProfile(user.tenantId, { linkedOpenalexIds: ids } as any);

    if (added.length > 0) {
      const tenant = await storage.getTenant(user.tenantId);
      if (tenant) {
        await storage.updateTenant(tenant.id, {
          notes: `[${new Date().toISOString().slice(0, 10)}] Researcher linked extra OpenAlex records: ${added.join(", ")}${tenant.notes ? `\n${tenant.notes}` : ""}`,
        });
      }
      // Linking someone else's record is a way to borrow their papers, so the
      // admin hears about every addition.
      sendAdminAlertEmail(`Extra OpenAlex records linked by ${user.email}`, [
        `${user.firstName || ""} ${user.lastName || ""} <${user.email}> (main record ${profile.openalexId}) linked:`,
        ...addedNames,
        "Check they're the same person; remove them from the customer's profile if not.",
      ]).catch((err) => console.error("Linked-records alert email failed:", err));
    }

    // Refresh publications in the background so the merged list appears.
    openalexService.syncResearcherData(profile.openalexId)
      .then(() => storage.updateTenantProfile(user.tenantId!, { lastSyncedAt: new Date() }))
      .catch((err) => console.error("Sync after linking records failed:", err));

    return res.json({ linkedOpenalexIds: ids });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || "Invalid request" });
    }
    console.error("Error linking OpenAlex records:", error);
    return res.status(500).json({ message: "Failed to update linked records" });
  }
});

async function getOwnProfile(req: Request) {
  const user = await storage.getUser(req.session.userId!);
  if (!user?.tenantId) return null;
  const profile = await storage.getResearcherProfileByTenant(user.tenantId);
  return profile ?? null;
}

router.get("/manual-publications", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const profile = await getOwnProfile(req);
    if (!profile) return res.status(404).json({ message: "No portfolio found for this account" });
    const pubs = await storage.getManualPublications(profile.id);
    return res.json({ publications: pubs });
  } catch (error) {
    console.error("Error listing manual publications:", error);
    return res.status(500).json({ message: "Failed to load your added publications" });
  }
});

const manualPublicationSchema = z.object({
  doi: z.string().trim().max(300).optional(),
  title: z.string().trim().max(1000).optional(),
  authorNames: z.string().trim().max(2000).optional(),
  journal: z.string().trim().max(500).optional(),
  publicationYear: z.number().int().min(1800).max(new Date().getFullYear() + 2).optional(),
  url: z.string().trim().url("Enter a full link starting with https://").max(1000).optional().or(z.literal("")),
  publicationType: z.string().trim().max(60).optional(),
});

// Add a publication by DOI (details looked up) or by hand (title required).
router.post("/manual-publications", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const profile = await getOwnProfile(req);
    if (!profile) return res.status(404).json({ message: "No portfolio found for this account" });
    const input = manualPublicationSchema.parse(req.body);

    const existing = await storage.getManualPublications(profile.id);
    if (existing.length >= 300) {
      return res.status(400).json({ message: "You've reached the limit of 300 added publications." });
    }

    let doi: string | null = null;
    if (input.doi) {
      doi = normalizeDoi(input.doi);
      if (!doi) return res.status(400).json({ message: "That doesn't look like a DOI. It should start with 10., like 10.1038/nature12373." });
      if (existing.some((p) => p.doi === doi)) {
        return res.status(409).json({ message: "You've already added this publication." });
      }
      if (profile.openalexId) {
        const synced = await storage.getPublications(profile.openalexId).catch(() => []);
        if (synced.some((p: any) => typeof p.doi === "string" && p.doi.toLowerCase().endsWith(doi!))) {
          return res.status(409).json({ message: "This publication is already on your list from OpenAlex." });
        }
      }
    }

    let details = {
      title: input.title || "",
      authorNames: input.authorNames || null,
      journal: input.journal || null,
      publicationYear: input.publicationYear ?? null,
      publicationType: input.publicationType || null,
    };
    if (doi && !input.title) {
      const found = await lookupDoi(doi);
      if (!found) {
        return res.status(404).json({ message: "We couldn't find that DOI. Check it, or add the publication by hand." });
      }
      details = found;
    }
    if (!details.title) {
      return res.status(400).json({ message: "Enter a DOI or a title." });
    }

    const created = await storage.createManualPublication({
      profileId: profile.id,
      title: details.title,
      authorNames: details.authorNames,
      journal: details.journal,
      publicationYear: details.publicationYear,
      publicationType: details.publicationType,
      doi,
      url: input.url || null,
    });
    return res.status(201).json({ publication: created, display: manualToPublication(created) });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || "Check the publication details" });
    }
    console.error("Error adding manual publication:", error);
    return res.status(500).json({ message: "Failed to add the publication" });
  }
});

router.delete("/manual-publications/:id", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const profile = await getOwnProfile(req);
    if (!profile) return res.status(404).json({ message: "No portfolio found for this account" });
    const removed = await storage.deleteManualPublication(req.params.id, profile.id);
    if (!removed) return res.status(404).json({ message: "Publication not found" });
    return res.json({ message: "Removed" });
  } catch (error) {
    console.error("Error removing manual publication:", error);
    return res.status(500).json({ message: "Failed to remove the publication" });
  }
});

// Change the researcher's <name>.scholar.name address. Custom (non-scholar.name)
// domains are managed by an admin and aren't touched here.
router.patch("/subdomain", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const user = await storage.getUser(req.session.userId!);
    if (!user?.tenantId) {
      return res.status(404).json({ message: "No portfolio found for this account" });
    }
    const subdomain = String(req.body?.subdomain ?? "").trim().toLowerCase();
    const error = validateSubdomain(subdomain);
    if (error) {
      return res.status(400).json({ message: error });
    }
    const hostname = `${subdomain}.scholar.name`;
    const domainsList = await storage.getDomainsByTenant(user.tenantId);
    const current = domainsList.find((d) => d.isSubdomain && d.hostname.endsWith(".scholar.name"));
    if (current?.hostname === hostname) {
      return res.json({ hostname });
    }
    if (!(await storage.isSubdomainAvailable(subdomain))) {
      return res.status(409).json({ message: "That address is already taken." });
    }
    if (current) {
      await storage.updateDomain(current.id, { hostname });
    } else {
      await storage.createDomain({
        tenantId: user.tenantId,
        hostname,
        isPrimary: !domainsList.some((d) => d.isPrimary),
        isSubdomain: true,
      });
    }
    return res.json({ hostname, previousHostname: current?.hostname ?? null });
  } catch (error: unknown) {
    console.error("Error changing subdomain:", error);
    return res.status(500).json({ message: "Failed to change your site address" });
  }
});

router.post("/sync", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const tenant = await storage.getTenantWithDetails(user.tenantId);
    if (!tenant?.profile?.openalexId) {
      return res.status(400).json({ message: "No OpenAlex ID configured" });
    }

    const dbProfile = await storage.getResearcherProfileByTenant(user.tenantId);
    if (!dbProfile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    // Create a sync log entry before starting
    const syncLog = await storage.createSyncLog({
      tenantId: user.tenantId,
      profileId: dbProfile.id,
      syncType: "full",
      status: "in_progress",
    });

    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Sync timed out after 45 seconds")), 45_000),
      );
      const syncResult = await Promise.race([
        openalexService.syncResearcherData(tenant.profile.openalexId),
        timeoutPromise,
      ]);

      await storage.updateSyncLog(syncLog.id, {
        status: "completed",
        completedAt: new Date(),
        itemsProcessed: syncResult.publicationsProcessed,
        itemsTotal: syncResult.worksCount,
      });

      // Update the last synced timestamp
      const profile = await storage.updateTenantProfile(user.tenantId, {
        lastSyncedAt: new Date(),
      });

      res.json({ profile, message: "Sync completed - your data has been refreshed from OpenAlex" });
    } catch (syncError: unknown) {
      const errorMsg = syncError instanceof Error ? syncError.message : "Unknown sync error";
      await storage.updateSyncLog(syncLog.id, {
        status: "failed",
        completedAt: new Date(),
        errorMessage: errorMsg,
      });
      throw syncError;
    }
  } catch (error: unknown) {
    console.error("Error syncing profile:", error);
    res.status(500).json({ message: "Failed to sync profile" });
  }
});

router.post("/upload-photo", isAuthenticated, uploadImage.single('photo'), async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const profile = await storage.getResearcherProfileByTenant(user.tenantId);
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    // fileFilter above already rejects anything not in IMAGE_MIME_EXTENSIONS
    const fileExtension = IMAGE_MIME_EXTENSIONS[req.file.mimetype] || 'jpg';
    const filename = `uploads/profile-images/${user.tenantId}-profile-${Date.now()}.${fileExtension}`;
    let profileImageUrl: string;

    const storageBucketId = process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID;
    if (storageBucketId) {
      // Use object storage (Replit)
      const objectStorage = new ObjectStorageClient({ bucketId: storageBucketId });
      const objectFilename = `public/profile-images/${user.tenantId}-profile-${Date.now()}.${fileExtension}`;

      const uploadResult = await objectStorage.uploadFromBytes(objectFilename, req.file.buffer);

      if (!uploadResult.ok) {
        console.error('Object storage upload error:', uploadResult.error);
        return res.status(500).json({ message: "Failed to upload file to storage" });
      }

      const publicPath = objectFilename.replace('public/', '');
      profileImageUrl = `/public-objects/${publicPath}`;
    } else {
      // Use local filesystem (A2 Hosting)
      profileImageUrl = await saveFileLocally(filename, req.file.buffer);
    }

    await deleteLocalFileFromUrl(profile.profileImageUrl);

    await storage.updateTenantProfile(user.tenantId, {
      profileImageUrl: profileImageUrl,
    });

    res.json({
      message: "Profile photo uploaded successfully",
      profileImageUrl: profileImageUrl,
    });
  } catch (error: unknown) {
    console.error("Error uploading profile photo:", error);
    res.status(500).json({ message: "Failed to upload profile photo" });
  }
});

// Image upload for the profile-sections rich-text editor. Unlike /upload-photo,
// this doesn't persist anything itself — it just returns a URL for the editor
// to embed in the section's JSON content, which gets saved via the existing
// /sections POST/PATCH routes.
router.post("/sections/upload-image", isAuthenticated, uploadImage.single('image'), async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    // fileFilter above already rejects anything not in IMAGE_MIME_EXTENSIONS
    const fileExtension = IMAGE_MIME_EXTENSIONS[req.file.mimetype] || 'jpg';
    const filename = `uploads/profile-sections/${user.tenantId}-section-${Date.now()}.${fileExtension}`;
    let url: string;

    const storageBucketId = process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID;
    if (storageBucketId) {
      const objectStorage = new ObjectStorageClient({ bucketId: storageBucketId });
      const objectFilename = `public/profile-sections/${user.tenantId}-section-${Date.now()}.${fileExtension}`;

      const uploadResult = await objectStorage.uploadFromBytes(objectFilename, req.file.buffer);

      if (!uploadResult.ok) {
        console.error('Object storage upload error:', uploadResult.error);
        return res.status(500).json({ message: "Failed to upload file to storage" });
      }

      const publicPath = objectFilename.replace('public/', '');
      url = `/public-objects/${publicPath}`;
    } else {
      url = await saveFileLocally(filename, req.file.buffer);
    }

    res.json({ url });
  } catch (error: unknown) {
    console.error("Error uploading section image:", error);
    res.status(500).json({ message: "Failed to upload image" });
  }
});

// CV/Resume upload with PDF support
const uploadDocument = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit for documents
  },
  fileFilter: (_req, file, cb) => {
    const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF and Word documents are allowed'));
    }
  },
});

router.post("/upload-cv", isAuthenticated, uploadDocument.single('cv'), async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const profile = await storage.getResearcherProfileByTenant(user.tenantId);
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    // Determine file extension from mimetype
    let fileExtension = 'pdf';
    if (req.file.mimetype === 'application/msword') {
      fileExtension = 'doc';
    } else if (req.file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      fileExtension = 'docx';
    }

    const filename = `uploads/cv-documents/${user.tenantId}-cv-${Date.now()}.${fileExtension}`;
    let cvUrl: string;

    const storageBucketId = process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID;
    if (storageBucketId) {
      // Use object storage (Replit)
      const objectStorage = new ObjectStorageClient({ bucketId: storageBucketId });
      const objectFilename = `public/cv-documents/${user.tenantId}-cv-${Date.now()}.${fileExtension}`;

      const uploadResult = await objectStorage.uploadFromBytes(objectFilename, req.file.buffer);

      if (!uploadResult.ok) {
        console.error('Object storage upload error:', uploadResult.error);
        return res.status(500).json({ message: "Failed to upload file to storage" });
      }

      const publicPath = objectFilename.replace('public/', '');
      cvUrl = `/public-objects/${publicPath}`;
    } else {
      // Use local filesystem (A2 Hosting)
      cvUrl = await saveFileLocally(filename, req.file.buffer);
    }

    await deleteLocalFileFromUrl(profile.cvUrl);

    await storage.updateTenantProfile(user.tenantId, {
      cvUrl: cvUrl,
    });

    res.json({
      message: "CV uploaded successfully",
      cvUrl: cvUrl,
    });
  } catch (error: unknown) {
    console.error("Error uploading CV:", error);
    res.status(500).json({ message: "Failed to upload CV" });
  }
});

// Delete CV
router.delete("/cv", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const profile = await storage.getResearcherProfileByTenant(user.tenantId);
    await deleteLocalFileFromUrl(profile?.cvUrl);

    await storage.updateTenantProfile(user.tenantId, {
      cvUrl: null,
    });

    res.json({ message: "CV removed successfully" });
  } catch (error: unknown) {
    console.error("Error removing CV:", error);
    res.status(500).json({ message: "Failed to remove CV" });
  }
});

// ==========================================
// PUBLICATION FEATURING
// ==========================================

// Get all publications for the researcher
router.get("/publications", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const tenant = await storage.getTenantWithDetails(user.tenantId);
    if (!tenant?.profile?.openalexId) {
      return res.status(400).json({ message: "No OpenAlex ID configured", publications: [] });
    }

    const publications = await storage.getPublicationsByOpenalexId(tenant.profile.openalexId);
    res.json({ publications });
  } catch (error: unknown) {
    console.error("Error getting publications:", error);
    res.status(500).json({ message: "Failed to get publications" });
  }
});

// Toggle publication featured status
router.patch("/publications/:publicationId/feature", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const { publicationId } = req.params;
    const { isFeatured } = req.body;

    if (typeof isFeatured !== 'boolean') {
      return res.status(400).json({ message: "isFeatured must be a boolean" });
    }

    // C2: Verify publication belongs to this user's researcher profile
    const tenant = await storage.getTenantWithDetails(user.tenantId);
    const pub = await storage.getPublicationById(publicationId);
    if (!pub || !tenant?.profile?.openalexId || pub.openalexId !== tenant.profile.openalexId) {
      return res.status(403).json({ message: "Not authorized to modify this publication" });
    }

    const publication = await storage.updatePublicationFeatured(publicationId, isFeatured);
    res.json({ publication });
  } catch (error: unknown) {
    console.error("Error updating publication featured status:", error);
    res.status(500).json({ message: "Failed to update publication" });
  }
});

// Upload PDF for a publication
router.post("/publications/:publicationId/upload-pdf", isAuthenticated, uploadDocument.single('pdf'), async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    if (req.file.mimetype !== 'application/pdf') {
      return res.status(400).json({ message: "Only PDF files are allowed" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const { publicationId } = req.params;

    // C2: Verify publication belongs to this user's researcher profile
    const tenant = await storage.getTenantWithDetails(user.tenantId);
    const pub = await storage.getPublicationById(publicationId);
    if (!pub || !tenant?.profile?.openalexId || pub.openalexId !== tenant.profile.openalexId) {
      return res.status(403).json({ message: "Not authorized to modify this publication" });
    }

    const filename = `uploads/publication-pdfs/${user.tenantId}-${publicationId}-${Date.now()}.pdf`;
    let pdfUrl: string;

    const storageBucketId = process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID;
    if (storageBucketId) {
      // Use object storage (Replit)
      const objectStorage = new ObjectStorageClient({ bucketId: storageBucketId });
      const objectFilename = `public/publication-pdfs/${user.tenantId}-${publicationId}-${Date.now()}.pdf`;

      const uploadResult = await objectStorage.uploadFromBytes(objectFilename, req.file.buffer);

      if (!uploadResult.ok) {
        console.error('Object storage upload error:', uploadResult.error);
        return res.status(500).json({ message: "Failed to upload file to storage" });
      }

      const publicPath = objectFilename.replace('public/', '');
      pdfUrl = `/public-objects/${publicPath}`;
    } else {
      // Use local filesystem (A2 Hosting)
      pdfUrl = await saveFileLocally(filename, req.file.buffer);
    }

    await deleteLocalFileFromUrl((pub as any).pdfUrl);

    const publication = await storage.updatePublicationPdf(publicationId, pdfUrl);

    res.json({
      message: "PDF uploaded successfully",
      publication,
    });
  } catch (error: unknown) {
    console.error("Error uploading publication PDF:", error);
    res.status(500).json({ message: "Failed to upload PDF" });
  }
});

// Delete publication PDF
router.delete("/publications/:publicationId/pdf", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const { publicationId } = req.params;

    // C2: Verify publication belongs to this user's researcher profile
    const tenant = await storage.getTenantWithDetails(user.tenantId);
    const pub = await storage.getPublicationById(publicationId);
    if (!pub || !tenant?.profile?.openalexId || pub.openalexId !== tenant.profile.openalexId) {
      return res.status(403).json({ message: "Not authorized to modify this publication" });
    }

    await deleteLocalFileFromUrl((pub as any).pdfUrl);
    const publication = await storage.updatePublicationPdf(publicationId, null);

    res.json({ message: "PDF removed successfully", publication });
  } catch (error: unknown) {
    console.error("Error removing publication PDF:", error);
    res.status(500).json({ message: "Failed to remove PDF" });
  }
});

// ==========================================
// PROFILE SECTIONS CRUD
// ==========================================

// Get all profile sections
router.get("/sections", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const profile = await storage.getResearcherProfileByTenant(user.tenantId);
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    const sections = await storage.getProfileSections(profile.id);
    res.json({ sections });
  } catch (error: unknown) {
    console.error("Error getting profile sections:", error);
    res.status(500).json({ message: "Failed to get profile sections" });
  }
});

// Create profile section
router.post("/sections", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const profile = await storage.getResearcherProfileByTenant(user.tenantId);
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    const { title, content, sectionType, sortOrder, isVisible } = req.body;

    if (!title || !content) {
      return res.status(400).json({ message: "Title and content are required" });
    }

    const section = await storage.createProfileSection({
      profileId: profile.id,
      title,
      content,
      sectionType: sectionType || 'custom',
      sortOrder: sortOrder || 0,
      // New sections start hidden unless the caller explicitly asks for them
      // to be visible immediately — previously any omitted `isVisible`
      // defaulted to true, so a section could go live on the public profile
      // the instant it was created, with no review step.
      isVisible: isVisible === true,
    });

    res.json({ section });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Unknown error";
    const errorStack = error instanceof Error ? error.stack : undefined;
    console.error("Error creating profile section:", errorMsg);
    console.error("Error stack:", errorStack);
    res.status(500).json({ message: "Failed to create profile section", error: errorMsg });
  }
});

// Update profile section
router.patch("/sections/:sectionId", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const profile = await storage.getResearcherProfileByTenant(user.tenantId);
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    const { sectionId } = req.params;

    // C2: Verify section belongs to this user's profile
    const existingSection = await storage.getProfileSectionById(sectionId);
    if (!existingSection || existingSection.profileId !== profile.id) {
      return res.status(403).json({ message: "Not authorized to modify this section" });
    }

    const { title, content, sectionType, sortOrder, isVisible } = req.body;

    const section = await storage.updateProfileSection(sectionId, {
      title,
      content,
      sectionType,
      sortOrder,
      isVisible,
    });

    res.json({ section });
  } catch (error: unknown) {
    console.error("Error updating profile section:", error);
    res.status(500).json({ message: "Failed to update profile section" });
  }
});

// Delete profile section
router.delete("/sections/:sectionId", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const profile = await storage.getResearcherProfileByTenant(user.tenantId);
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    const { sectionId } = req.params;

    // C2: Verify section belongs to this user's profile
    const existingSection = await storage.getProfileSectionById(sectionId);
    if (!existingSection || existingSection.profileId !== profile.id) {
      return res.status(403).json({ message: "Not authorized to delete this section" });
    }

    await storage.deleteProfileSection(sectionId);

    res.json({ message: "Section deleted successfully" });
  } catch (error: unknown) {
    console.error("Error deleting profile section:", error);
    res.status(500).json({ message: "Failed to delete profile section" });
  }
});

// Reorder profile sections
router.post("/sections/reorder", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const profile = await storage.getResearcherProfileByTenant(user.tenantId);
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    const { sectionIds } = req.body;

    if (!Array.isArray(sectionIds)) {
      return res.status(400).json({ message: "sectionIds must be an array" });
    }

    // C2: Verify all sections belong to this user's profile
    const userSections = await storage.getProfileSections(profile.id);
    const userSectionIds = new Set(userSections.map((s: any) => s.id));
    const unauthorized = sectionIds.filter((id: string) => !userSectionIds.has(id));
    if (unauthorized.length > 0) {
      return res.status(403).json({ message: "Not authorized to reorder these sections" });
    }

    await storage.reorderProfileSections(sectionIds);

    res.json({ message: "Sections reordered successfully" });
  } catch (error: unknown) {
    console.error("Error reordering sections:", error);
    res.status(500).json({ message: "Failed to reorder sections" });
  }
});

// ==========================================
// SYNC LOGS
// ==========================================

// Get sync logs for the researcher
router.get("/sync-logs", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user || !user.tenantId) {
      return res.status(404).json({ message: "No tenant associated with this user" });
    }

    const profile = await storage.getResearcherProfileByTenant(user.tenantId);
    if (!profile) {
      return res.status(404).json({ message: "Profile not found" });
    }

    const logs = await storage.getSyncLogs(profile.id);
    res.json({ logs });
  } catch (error: unknown) {
    console.error("Error getting sync logs:", error);
    res.status(500).json({ message: "Failed to get sync logs" });
  }
});

// Download everything the researcher has put into their account, as JSON.
// Publication metadata comes from OpenAlex and is public, so only the parts the
// researcher controls (featured flags, uploaded PDFs) are included.
router.get("/export", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const user = await storage.getUser(req.session.userId!);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    const { passwordHash: _passwordHash, emailVerificationToken: _token, ...account } = user as any;
    const tenant = user.tenantId ? await storage.getTenant(user.tenantId) : undefined;
    const profile = user.tenantId ? await storage.getResearcherProfileByTenant(user.tenantId) : undefined;
    const [domainsList, sections, pubs, payments] = await Promise.all([
      user.tenantId ? storage.getDomainsByTenant(user.tenantId) : Promise.resolve([]),
      profile ? storage.getProfileSections(profile.id) : Promise.resolve([]),
      profile?.openalexId ? storage.getPublicationsByOpenalexId(profile.openalexId) : Promise.resolve([]),
      user.tenantId ? storage.getPaymentsByTenant(user.tenantId).catch(() => []) : Promise.resolve([]),
    ]);
    const addedPublications = profile ? await storage.getManualPublications(profile.id).catch(() => []) : [];

    const exportData = {
      exportedAt: new Date().toISOString(),
      account,
      portfolio: tenant ? {
        name: tenant.name,
        plan: tenant.plan,
        status: tenant.status,
        trialEndsAt: tenant.trialEndsAt,
        subscriptionEndDate: tenant.subscriptionEndDate,
        createdAt: tenant.createdAt,
        addresses: domainsList.map((d) => d.hostname),
      } : null,
      profile: profile ?? null,
      customSections: sections,
      addedPublications,
      publicationChoices: pubs
        .filter((p: any) => p.isFeatured || p.pdfUrl)
        .map((p: any) => ({ title: p.title, doi: p.doi, featured: !!p.isFeatured, uploadedPdf: p.pdfUrl || null })),
      payments: (payments as any[]).map((p) => ({
        orderNumber: p.orderNumber, amount: p.amount, currency: p.currency, status: p.status, plan: p.plan, createdAt: p.createdAt,
      })),
    };

    const filename = `scholar-name-export-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.send(JSON.stringify(exportData, null, 2));
  } catch (error: unknown) {
    console.error("Error exporting account data:", error);
    return res.status(500).json({ message: "Failed to export your data" });
  }
});

const deleteAccountSchema = z.object({ password: z.string().min(1, "Enter your password to confirm") });

// Permanently delete the researcher's account, portfolio and uploads.
router.delete("/account", isAuthenticated, async (req: Request, res: Response) => {
  try {
    const { password } = deleteAccountSchema.parse(req.body);
    const user = await storage.getUser(req.session.userId!);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    if (user.role === "admin") {
      return res.status(400).json({ message: "Admin accounts can't be deleted from here." });
    }
    const passwordOk = user.passwordHash !== "NEEDS_RESET" && await bcrypt.compare(password, user.passwordHash);
    if (!passwordOk) {
      return res.status(400).json({ message: "That password isn't right." });
    }

    if (user.tenantId) {
      const tenantUsers = await storage.getUsersByTenant(user.tenantId);
      const profile = await storage.getResearcherProfileByTenant(user.tenantId);
      // A portfolio shared with other accounts (admin-created institutional
      // setups) stays; only this person's login goes.
      if (tenantUsers.length > 1) {
        await storage.deleteUser(user.id);
      } else {
        const uploads: Array<string | null | undefined> = [profile?.profileImageUrl, profile?.cvUrl];
        if (profile?.openalexId) {
          const pubs = await storage.getPublicationsByOpenalexId(profile.openalexId).catch(() => []);
          uploads.push(...pubs.map((p: any) => p.pdfUrl));
        }
        await storage.deleteTenant(user.tenantId);
        await Promise.all(uploads.map((url) => deleteLocalFileFromUrl(url).catch(() => undefined)));
      }
    } else {
      await storage.deleteUser(user.id);
    }

    console.log(`[account] User ${user.id} deleted their account`);
    req.session.destroy(() => {
      res.clearCookie("connect.sid");
      res.json({ message: "Your account has been deleted." });
    });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || "Invalid request" });
    }
    console.error("Error deleting account:", error);
    return res.status(500).json({ message: "Failed to delete your account" });
  }
});

export default router;
