import { Router, Request, Response } from "express";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { storage } from "./storage";
import { isAuthenticated, isAdmin, loginRateLimit, sendClaimApprovedEmail } from "./auth";
import { TENANT_PLANS, TENANT_STATUSES, type PlanType, type TenantStatus } from "@shared/schema";
import { forceSyncTenant, runScheduledSync } from "./services/syncScheduler";
import { canTransition, appendTransitionNote } from "./tenantLifecycle";

const router = Router();

// Admin login schema
const adminLoginSchema = z.object({
  email: z.string().email("Invalid email"),
  password: z.string().min(1, "Password is required"),
});

// Admin login
router.post("/login", loginRateLimit, async (req: Request, res: Response) => {
  try {
    const { email, password } = adminLoginSchema.parse(req.body);

    const user = await storage.getUserByEmail(email);
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.role !== "admin") {
      return res.status(403).json({ message: "Access denied. Admin privileges required." });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: "Account is deactivated" });
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    // Regenerate session to prevent session fixation attacks
    req.session.regenerate((err) => {
      if (err) {
        console.error("Session regeneration error:", err);
        return res.status(500).json({ message: "Login failed" });
      }

      // Set session data
      req.session.userId = user.id;
      req.session.userRole = user.role;
      req.session.isAuthenticated = true;

      req.session.save((saveErr) => {
        if (saveErr) {
          console.error("Session save error:", saveErr);
          return res.status(500).json({ message: "Login failed" });
        }

        return res.json({
          message: "Login successful",
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role,
          },
        });
      });
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: "Validation error", errors: error.errors });
    }
    console.error("Admin login error:", error);
    return res.status(500).json({ message: "Login failed" });
  }
});

// Admin logout
router.post("/logout", (req: Request, res: Response) => {
  req.session.destroy((err) => {
    if (err) {
      console.error("Logout error:", err);
      return res.status(500).json({ message: "Logout failed" });
    }
    res.clearCookie("connect.sid");
    return res.json({ message: "Logged out successfully" });
  });
});

// Get current admin user (for session check)
router.get("/me", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const userId = req.session.userId;
    if (!userId) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    const user = await storage.getUser(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.json({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Get admin user error:", error);
    return res.status(500).json({ message: "Failed to get user info" });
  }
});

const createTenantSchema = z.object({
  name: z.string().min(1, "Name is required"),
  plan: z.enum(TENANT_PLANS).default("starter"),
  contactEmail: z.string().email().optional().or(z.literal("")),
  notes: z.string().optional(),
});

const createDomainSchema = z.object({
  hostname: z.string().min(1, "Hostname is required"),
  isPrimary: z.boolean().default(false),
  isSubdomain: z.boolean().default(false),
});

const createTenantUserSchema = z.object({
  email: z.string().email("Invalid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
});

router.get("/tenants", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const allTenants = await storage.getAllTenants();

    const tenantsWithDetails = await Promise.all(
      allTenants.map(async (tenant: any) => {
        const domainsList = await storage.getDomainsByTenant(tenant.id);
        const usersList = await storage.getUsersByTenant(tenant.id);
        const profile = await storage.getResearcherProfileByTenant(tenant.id);

        return {
          ...tenant,
          domains: domainsList,
          users: usersList,
          profile: profile || null,
        };
      })
    );

    return res.json({ tenants: tenantsWithDetails });
  } catch (error) {
    console.error("Get tenants error:", error);
    return res.status(500).json({ message: "Failed to fetch tenants" });
  }
});

router.get("/tenants/:id", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    const domainsList = await storage.getDomainsByTenant(tenant.id);
    const usersList = await storage.getUsersByTenant(tenant.id);
    const profile = await storage.getResearcherProfileByTenant(tenant.id);

    return res.json({
      tenant: {
        ...tenant,
        domains: domainsList,
        users: usersList,
        profile: profile || null,
      },
    });
  } catch (error) {
    console.error("Get tenant error:", error);
    return res.status(500).json({ message: "Failed to fetch tenant" });
  }
});

router.get("/tenants/:id/payments", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const payments = await storage.getPaymentsByTenant(req.params.id);
    return res.json({ payments });
  } catch (error) {
    console.error("Get tenant payments error:", error);
    return res.status(500).json({ message: "Failed to fetch payments" });
  }
});

router.get("/tenants/:id/sync-logs", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const logs = await storage.getSyncLogsByTenant(req.params.id, 20);
    return res.json({ logs });
  } catch (error) {
    console.error("Get tenant sync logs error:", error);
    return res.status(500).json({ message: "Failed to fetch sync logs" });
  }
});

router.get("/tenants/:id/analytics", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const summary = await storage.getAnalyticsSummaryByTenant(req.params.id, 30);
    return res.json({ summary });
  } catch (error) {
    console.error("Get tenant analytics error:", error);
    return res.status(500).json({ message: "Failed to fetch analytics" });
  }
});

router.post("/tenants", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const validatedData = createTenantSchema.parse(req.body);

    const tenant = await storage.createTenant({
      ...validatedData,
      status: "pending" as TenantStatus,
      plan: validatedData.plan as PlanType,
      syncFrequency: "monthly",
      // Admin-created customers are vetted by whoever creates them.
      claimApprovedAt: new Date(),
    });

    await storage.upsertResearcherProfile({
      tenantId: tenant.id,
      openalexId: undefined,
      displayName: validatedData.name,
      isPublic: false,
    });

    return res.status(201).json({
      message: "Tenant created successfully",
      tenant,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: "Validation error",
        errors: error.errors,
      });
    }
    console.error("Create tenant error:", error);
    return res.status(500).json({ message: "Failed to create tenant" });
  }
});

router.patch("/tenants/:id", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    // Status is intentionally excluded here — it's changed via the constrained
    // POST /tenants/:id/status transition endpoint below, not a free-form PATCH.
    const updateSchema = z.object({
      name: z.string().min(1).optional(),
      plan: z.enum(TENANT_PLANS).optional(),
      contactEmail: z.string().email().optional().nullable().or(z.literal("")),
      logoUrl: z.string().optional().nullable(),
      notes: z.string().optional().nullable(),
      subscriptionStartDate: z.string().optional().nullable(),
      subscriptionEndDate: z.string().optional().nullable(),
    });

    const validatedData = updateSchema.parse(req.body);

    const updateData: any = { ...validatedData };
    if (validatedData.plan) {
      updateData.syncFrequency = "monthly";
    }
    if (validatedData.subscriptionStartDate) {
      updateData.subscriptionStartDate = new Date(validatedData.subscriptionStartDate);
    }
    if (validatedData.subscriptionEndDate) {
      updateData.subscriptionEndDate = new Date(validatedData.subscriptionEndDate);
    }

    const tenant = await storage.updateTenant(req.params.id, updateData);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    return res.json({
      message: "Tenant updated",
      tenant,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: "Validation error",
        errors: error.errors,
      });
    }
    console.error("Update tenant error:", error);
    return res.status(500).json({ message: "Failed to update tenant" });
  }
});

router.delete("/tenants/:id", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    await storage.deleteTenant(req.params.id);

    return res.json({ message: "Tenant deleted successfully" });
  } catch (error) {
    console.error("Delete tenant error:", error);
    return res.status(500).json({ message: "Failed to delete tenant" });
  }
});

router.post("/tenants/:id/domains", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    const validatedData = createDomainSchema.parse(req.body);

    const existingDomain = await storage.getDomainByHostname(validatedData.hostname);
    if (existingDomain) {
      return res.status(400).json({ message: "Domain already exists" });
    }

    if (validatedData.isPrimary) {
      const existingDomains = await storage.getDomainsByTenant(req.params.id);
      for (const d of existingDomains) {
        if (d.isPrimary) {
          await storage.updateDomain(d.id, { isPrimary: false });
        }
      }
    }

    const domain = await storage.createDomain({
      tenantId: req.params.id,
      ...validatedData,
    });

    return res.status(201).json({
      message: "Domain added",
      domain,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: "Validation error",
        errors: error.errors,
      });
    }
    console.error("Add domain error:", error);
    return res.status(500).json({ message: "Failed to add domain" });
  }
});

router.delete("/tenants/:tenantId/domains/:domainId", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const domain = await storage.getDomain(req.params.domainId);
    if (!domain || domain.tenantId !== req.params.tenantId) {
      return res.status(404).json({ message: "Domain not found" });
    }

    await storage.deleteDomain(req.params.domainId);

    return res.json({ message: "Domain deleted" });
  } catch (error) {
    console.error("Delete domain error:", error);
    return res.status(500).json({ message: "Failed to delete domain" });
  }
});

router.post("/tenants/:id/users", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    const validatedData = createTenantUserSchema.parse(req.body);

    const existingUser = await storage.getUserByEmail(validatedData.email);
    if (existingUser) {
      return res.status(400).json({ message: "Email already in use" });
    }

    const passwordHash = await bcrypt.hash(validatedData.password, 12);

    const user = await storage.createUser({
      tenantId: req.params.id,
      email: validatedData.email,
      passwordHash,
      firstName: validatedData.firstName,
      lastName: validatedData.lastName,
      role: "researcher",
      isActive: true,
    });

    const { passwordHash: _, ...safeUser } = user;

    return res.status(201).json({
      message: "User created",
      user: safeUser,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: "Validation error",
        errors: error.errors,
      });
    }
    console.error("Create tenant user error:", error);
    return res.status(500).json({ message: "Failed to create user" });
  }
});

router.patch("/tenants/:id/profile", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    const updateProfileSchema = z.object({
      openalexId: z.string().optional().nullable(),
    });

    const validatedData = updateProfileSchema.parse(req.body);

    const profile = await storage.updateTenantProfile(req.params.id, {
      openalexId: validatedData.openalexId || null,
    });

    return res.json({
      message: "Profile updated",
      profile,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: "Validation error",
        errors: error.errors,
      });
    }
    console.error("Update profile error:", error);
    return res.status(500).json({ message: "Failed to update profile" });
  }
});

router.post("/tenants/:id/activate", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    const domainsList = await storage.getDomainsByTenant(req.params.id);
    if (domainsList.length === 0) {
      return res.status(400).json({ message: "Add at least one domain before activating" });
    }

    const usersList = await storage.getUsersByTenant(req.params.id);
    if (usersList.length === 0) {
      return res.status(400).json({ message: "Create at least one user before activating" });
    }

    const updatedTenant = await storage.updateTenant(req.params.id, {
      status: "active" as TenantStatus,
      subscriptionStartDate: new Date(),
    });

    return res.json({
      message: "Tenant activated",
      tenant: updatedTenant,
    });
  } catch (error) {
    console.error("Activate tenant error:", error);
    return res.status(500).json({ message: "Failed to activate tenant" });
  }
});

function prependAdminNote(existingNotes: string | null, action: string): string {
  const line = `[${new Date().toISOString().slice(0, 10)}] ${action}`;
  return existingNotes ? `${line}\n${existingNotes}` : line;
}

// Ownership review for self-serve signups: the public site stays offline until
// an admin confirms the account holder is the researcher they claimed.
router.post("/tenants/:id/approve-claim", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    const usersList = await storage.getUsersByTenant(tenant.id);
    const verifiedUser = usersList.find((u) => u.emailVerifiedAt);
    if (!verifiedUser) {
      return res.status(400).json({ message: "The account holder hasn't verified their email yet. Approve once they have." });
    }

    const updatedTenant = await storage.updateTenant(tenant.id, {
      claimApprovedAt: new Date(),
      notes: prependAdminNote(tenant.notes, "Ownership claim approved"),
    });

    if (!tenant.claimApprovedAt) {
      const domainsList = await storage.getDomainsByTenant(tenant.id);
      const primary = domainsList.find((d) => d.isPrimary) || domainsList[0];
      sendClaimApprovedEmail(verifiedUser.email, verifiedUser.firstName || "there", primary ? `https://${primary.hostname}` : null)
        .catch((err) => console.error("Claim-approved email failed:", err));
    }

    return res.json({ message: "Claim approved", tenant: updatedTenant });
  } catch (error) {
    console.error("Approve claim error:", error);
    return res.status(500).json({ message: "Failed to approve claim" });
  }
});

router.post("/tenants/:id/revoke-claim", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }
    const updatedTenant = await storage.updateTenant(tenant.id, {
      claimApprovedAt: null,
      notes: prependAdminNote(tenant.notes, "Ownership claim approval revoked"),
    });
    return res.json({ message: "Claim approval revoked", tenant: updatedTenant });
  } catch (error) {
    console.error("Revoke claim error:", error);
    return res.status(500).json({ message: "Failed to revoke claim" });
  }
});

const extendTrialSchema = z.object({ days: z.number().int().min(1).max(90) });

// Give a trial researcher more time (e.g. while payments aren't live yet).
router.post("/tenants/:id/extend-trial", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const { days } = extendTrialSchema.parse(req.body);
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }
    if (tenant.plan !== "free") {
      return res.status(400).json({ message: "This customer is on a paid plan. Record a payment or edit the subscription end date instead." });
    }
    const from = tenant.trialEndsAt && tenant.trialEndsAt > new Date() ? tenant.trialEndsAt : new Date();
    const trialEndsAt = new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
    const updatedTenant = await storage.updateTenant(tenant.id, {
      trialEndsAt,
      notes: prependAdminNote(tenant.notes, `Trial extended by ${days} days to ${trialEndsAt.toISOString().slice(0, 10)}`),
    });
    return res.json({ message: `Trial now ends ${trialEndsAt.toISOString().slice(0, 10)}`, tenant: updatedTenant });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: "Choose between 1 and 90 days" });
    }
    console.error("Extend trial error:", error);
    return res.status(500).json({ message: "Failed to extend trial" });
  }
});

const manualPaymentSchema = z.object({
  plan: z.enum(["starter", "professional"]),
  billingPeriod: z.enum(["monthly", "yearly"]),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, "Enter an amount like 95.88"),
  currency: z.string().trim().min(3).max(3).default("USD"),
  method: z.enum(["bank_transfer", "cash", "card_offline", "wallet", "other"]),
  reference: z.string().trim().max(200).optional(),
});

// Record a payment taken outside MontyPay (bank transfer, cash, wallet) and
// extend the subscription the same way an online payment would.
router.post("/tenants/:id/manual-payment", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const data = manualPaymentSchema.parse(req.body);
    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }
    const tenantUsers = await storage.getUsersByTenant(tenant.id);
    const owner = tenantUsers[0];
    const customerEmail = owner?.email || tenant.contactEmail || "unknown";
    const customerName = owner ? `${owner.firstName || ""} ${owner.lastName || ""}`.trim() || tenant.name : tenant.name;

    const now = new Date();
    // Renewals stack on whatever paid time is left rather than resetting it.
    const from = tenant.plan !== "free" && tenant.subscriptionEndDate && tenant.subscriptionEndDate > now
      ? new Date(tenant.subscriptionEndDate)
      : now;
    const subscriptionEndDate = new Date(from);
    if (data.billingPeriod === "yearly") {
      subscriptionEndDate.setFullYear(subscriptionEndDate.getFullYear() + 1);
    } else {
      subscriptionEndDate.setMonth(subscriptionEndDate.getMonth() + 1);
    }

    const adminUser = await storage.getUser(req.session.userId!);
    const payment = await storage.createPayment({
      tenantId: tenant.id,
      orderNumber: `MANUAL-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      amount: data.amount,
      currency: data.currency.toUpperCase(),
      status: "completed",
      plan: data.plan,
      billingPeriod: data.billingPeriod,
      customerEmail,
      customerName,
      metadata: { manual: true, method: data.method, reference: data.reference || null, recordedBy: adminUser?.email || null },
    } as any);
    await storage.updatePaymentStatus(payment.orderNumber, "completed").catch(() => undefined);

    const updatedTenant = await storage.updateTenant(tenant.id, {
      plan: data.plan,
      status: tenant.status === "pending" ? "active" : tenant.status,
      subscriptionStartDate: from === now ? now : tenant.subscriptionStartDate,
      subscriptionEndDate,
      trialEndsAt: null,
      notes: prependAdminNote(
        tenant.notes,
        `Manual payment ${data.amount} ${data.currency.toUpperCase()} (${data.method.replace("_", " ")}${data.reference ? `, ref ${data.reference}` : ""}) — ${data.plan} ${data.billingPeriod} until ${subscriptionEndDate.toISOString().slice(0, 10)}`,
      ),
    } as any);

    return res.json({
      message: `Payment recorded. Paid until ${subscriptionEndDate.toISOString().slice(0, 10)}.`,
      payment,
      tenant: updatedTenant,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: error.errors[0]?.message || "Invalid payment details" });
    }
    console.error("Manual payment error:", error);
    return res.status(500).json({ message: "Failed to record payment" });
  }
});

const statusTransitionSchema = z.object({
  status: z.enum(TENANT_STATUSES),
  reason: z.string().optional(),
});

// Constrained status changes (Suspend/Reactivate/Cancel/Activate) replacing a
// raw enum PATCH that allowed jumping between any two statuses with no
// state-machine check (e.g. pending -> cancelled directly).
router.post("/tenants/:id/status", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const { status: targetStatus, reason } = statusTransitionSchema.parse(req.body);

    const tenant = await storage.getTenant(req.params.id);
    if (!tenant) {
      return res.status(404).json({ message: "Tenant not found" });
    }

    const currentStatus = tenant.status as TenantStatus;
    if (!canTransition(currentStatus, targetStatus)) {
      return res.status(400).json({
        message: `Cannot change status from "${currentStatus}" to "${targetStatus}"`,
      });
    }

    // pending -> active reuses the existing activation preconditions
    // (at least one domain and one user) rather than duplicating them.
    if (currentStatus === "pending" && targetStatus === "active") {
      const domainsList = await storage.getDomainsByTenant(req.params.id);
      if (domainsList.length === 0) {
        return res.status(400).json({ message: "Add at least one domain before activating" });
      }
      const usersList = await storage.getUsersByTenant(req.params.id);
      if (usersList.length === 0) {
        return res.status(400).json({ message: "Create at least one user before activating" });
      }
    }

    const updatedTenant = await storage.updateTenant(req.params.id, {
      status: targetStatus,
      notes: appendTransitionNote(tenant.notes, currentStatus, targetStatus, reason),
      ...(currentStatus === "pending" && targetStatus === "active" ? { subscriptionStartDate: new Date() } : {}),
    });

    return res.json({
      message: `Status changed to ${targetStatus}`,
      tenant: updatedTenant,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ message: "Invalid status", errors: error.errors });
    }
    console.error("Tenant status transition error:", error);
    return res.status(500).json({ message: "Failed to change tenant status" });
  }
});

// Sync management endpoints
router.get("/sync/logs", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const dbLogs = await storage.getAllSyncLogs(50);
    const logs = dbLogs.map((log) => ({
      tenantId: log.tenantId,
      tenantName: log.tenantName,
      status: log.status,
      message: log.errorMessage || (log.status === "skipped" ? "Not due for sync" : "Data synced successfully from OpenAlex"),
      startedAt: log.startedAt,
      completedAt: log.completedAt,
      itemsProcessed: log.itemsProcessed,
    }));
    return res.json({ logs });
  } catch (error) {
    console.error("Get sync logs error:", error);
    return res.status(500).json({ message: "Failed to get sync logs" });
  }
});

router.post("/sync/run", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const stats = await runScheduledSync();
    return res.json({
      message: "Scheduled sync completed",
      stats,
    });
  } catch (error) {
    console.error("Run sync error:", error);
    return res.status(500).json({ message: "Failed to run sync" });
  }
});

router.post("/tenants/:id/sync", isAuthenticated, isAdmin, async (req: Request, res: Response) => {
  try {
    const log = await forceSyncTenant(req.params.id);
    if (!log) {
      return res.status(404).json({ message: "Tenant not found" });
    }
    return res.json({
      message: log.status === 'success' ? 'Sync completed successfully' : log.message,
      log,
    });
  } catch (error) {
    console.error("Force sync error:", error);
    return res.status(500).json({ message: "Failed to sync tenant" });
  }
});

export default router;
