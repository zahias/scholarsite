import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import GlobalFooter from "@/components/GlobalFooter";
import { ThemePreviewSwatch } from "@/components/ThemePreviewSwatch";
import SectionEditor, { type SectionEditorHandle } from "@/components/SectionEditor";
import { parseSectionContentForEditing, extractPlainTextPreview } from "@/lib/renderSectionContent";
import { titleCaseName } from "@shared/formatName";
import SiteAddressField, { type SiteAddressStatus } from "@/components/SiteAddressField";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  MeasuringStrategy,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
  useSortable,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Theme, ThemeConfig } from "@shared/schema";
import {
  User,
  Globe,
  LogOut,
  Save,
  ExternalLink,
  BookOpen,
  Award,
  BarChart3,
  Palette,
  Settings,
  RefreshCw,
  Search,
  CheckCircle,
  CheckCircle2,
  AlertCircle,
  Camera,
  Upload,
  QrCode,
  Download,
  FileText,
  Eye,
  EyeOff,
  Lock,
  Loader2,
  Trash2,
  Star,
  GripVertical,
  Plus,
  Edit2,
  History,
  Clock,
  XCircle,
} from "lucide-react";

// dnd-kit's default MeasuringStrategy.Always re-measures every droppable rect
// on every render — including ones caused by clicking Edit/Delete/visibility-
// toggle buttons that have nothing to do with dragging — which was
// triggering a "Cannot update a component while rendering a different
// component" warning on those unrelated clicks. Only measuring while an
// actual drag is in progress avoids that.
const sectionDragMeasuring = {
  droppable: { strategy: MeasuringStrategy.WhileDragging },
};

// ───── Types ─────

interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  emailVerifiedAt: string | null;
}

interface TenantProfile {
  id: string;
  tenantId: string;
  openalexId: string | null;
  linkedOpenalexIds?: string[] | null;
  displayName: string | null;
  title: string | null;
  currentPosition: string | null;
  currentAffiliation: string | null;
  currentAffiliationUrl: string | null;
  email: string | null;
  bio: string | null;
  lastName: string | null;
  customCss: string | null;
  socialLinks: Record<string, string> | null;
  featuredWorks: string[] | null;
  lastSyncedAt: string | null;
  profileImageUrl: string | null;
  orcidUrl: string | null;
  googleScholarUrl: string | null;
  researchGateUrl: string | null;
  linkedinUrl: string | null;
  websiteUrl: string | null;
  twitterUrl: string | null;
  isPublic: boolean;
  cvUrl: string | null;
  selectedThemeId: string | null;
}

interface Domain {
  id: string;
  hostname: string;
  isPrimary: boolean;
}

interface TenantData {
  id: string;
  name: string;
  plan: string;
  status: string;
  trialEndsAt: string | null;
  accessState?: string;
  accessMessage?: string;
  hasServiceAccess?: boolean;
  claimApproved?: boolean;
  domains: Domain[];
  profile: TenantProfile | null;
}

interface Publication {
  id: string;
  openalexId: string;
  workId: string;
  title: string;
  authorNames: string | null;
  journal: string | null;
  publicationYear: number | null;
  citationCount: number;
  doi: string | null;
  isOpenAccess: boolean;
  publicationType: string | null;
  isFeatured: boolean;
  pdfUrl: string | null;
}

interface ProfileSection {
  id: string;
  profileId: string;
  title: string;
  content: string;
  sectionType: string;
  sortOrder: number;
  isVisible: boolean;
}

interface SyncLog {
  id: string;
  tenantId: string | null;
  profileId: string | null;
  syncType: string;
  status: string;
  itemsProcessed: number;
  itemsTotal: number | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

interface OpenAlexAuthor {
  id: string;
  display_name: string;
  works_count: number;
  cited_by_count: number;
  affiliations?: Array<{ institution: { display_name: string } }>;
  topics?: Array<{ display_name: string }>;
}

interface AuthorSearchResult {
  id: string;
  display_name: string;
  hint: string;
  works_count: number;
  cited_by_count: number;
}

interface SearchResponse {
  results: AuthorSearchResult[];
}

// ───── Consolidated profile form state ─────

interface ProfileFormState {
  displayName: string;
  title: string;
  currentPosition: string;
  currentAffiliation: string;
  currentAffiliationUrl: string;
  email: string;
  bio: string;
  websiteUrl: string;
  twitterUrl: string;
  linkedinUrl: string;
  googleScholarUrl: string;
  orcidUrl: string;
  researchGateUrl: string;
}

const emptyProfileForm: ProfileFormState = {
  displayName: "",
  title: "",
  currentPosition: "",
  currentAffiliation: "",
  currentAffiliationUrl: "",
  email: "",
  bio: "",
  websiteUrl: "",
  twitterUrl: "",
  linkedinUrl: "",
  googleScholarUrl: "",
  orcidUrl: "",
  researchGateUrl: "",
};

// ───── Sortable section row (drag-to-reorder) ─────
// useSortable is a hook, so each row needs its own component instance rather
// than being called inline inside a .map() callback.
interface SortableSectionRowProps {
  section: ProfileSection;
  chip: (color?: "green" | "amber" | "red" | "blue") => React.CSSProperties;
  btnIcon: (danger?: boolean) => React.CSSProperties;
  onEdit: () => void;
  onToggleVisibility: () => void;
  onDelete: () => void;
}

function SortableSectionRow({ section, chip, btnIcon, onEdit, onToggleVisibility, onDelete }: SortableSectionRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: section.id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    display: "flex",
    alignItems: "flex-start",
    gap: 10,
    padding: "14px 14px",
    borderRadius: 10,
    border: "1px solid rgba(11,31,58,.08)",
    background: "#F8F9FA",
  };

  return (
    <div ref={setNodeRef} style={style}>
      <button
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder "${section.title}"`}
        style={{ background: "none", border: "none", padding: 0, marginTop: 2, cursor: "grab", flexShrink: 0, touchAction: "none" }}
      >
        <GripVertical size={15} style={{ color: "#75777E" }} />
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
          <h5 style={{ fontSize: 14, fontWeight: 600, color: "#0B1F3A", margin: 0 }}>{section.title}</h5>
          <span style={chip()}>{section.sectionType}</span>
          {!section.isVisible && <span style={chip("amber")}>Hidden</span>}
        </div>
        <p style={{ fontSize: 13, color: "#75777E", margin: 0, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
          {extractPlainTextPreview(section.content)}
        </p>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
        <button style={btnIcon()} aria-label={`Edit "${section.title}"`} onClick={onEdit}>
          <Edit2 size={14} />
        </button>
        <button style={btnIcon()} aria-label={section.isVisible ? `Hide "${section.title}"` : `Show "${section.title}"`} onClick={onToggleVisibility}>
          {section.isVisible ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>
        <button style={btnIcon(true)} aria-label={`Delete "${section.title}"`} onClick={onDelete}>
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

// ───── Component ─────

// Download-my-data and delete-my-account, as the Privacy Policy promises.
function AccountDataCard(styles: {
  cardStyle: React.CSSProperties; cardHeaderStyle: React.CSSProperties; cardTitleStyle: React.CSSProperties;
  cardDescStyle: React.CSSProperties; cardBodyStyle: React.CSSProperties; inputStyle: React.CSSProperties; labelStyle: React.CSSProperties;
}) {
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/researcher/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Couldn't delete your account");
      return data;
    },
    onSuccess: () => {
      try { localStorage.removeItem("pendingOpenalexConnect"); } catch { /* storage unavailable */ }
      queryClient.clear();
      window.location.href = "https://scholar.name/?account=deleted";
    },
    onError: (err: Error) => setError(err.message),
  });

  const canDelete = password.length > 0 && confirmText.trim().toUpperCase() === "DELETE" && !deleteMutation.isPending;

  return (
    <div style={styles.cardStyle} data-testid="card-account-data">
      <div style={styles.cardHeaderStyle}>
        <div style={styles.cardTitleStyle}><Download size={17} style={{ color: "#0B1F3A" }} /> Your data</div>
        <div style={styles.cardDescStyle}>Download a copy of your data or delete your account</div>
      </div>
      <div style={{ ...styles.cardBodyStyle, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13.5, color: "#44474D", flex: 1, minWidth: 200 }}>
            Your account details, profile, custom sections, publication choices and payment history, as a JSON file.
          </span>
          <a href="/api/researcher/export" download
            style={{ fontSize: 13, fontWeight: 600, color: "#0B1F3A", border: "1px solid rgba(11,31,58,.18)", borderRadius: 7, padding: "8px 14px", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6 }}
            data-testid="link-export-data">
            <Download size={13} /> Download my data
          </a>
        </div>
        <hr style={{ border: "none", borderTop: "1px solid rgba(11,31,58,.07)", margin: 0 }} />
        <div>
          <p style={{ ...styles.labelStyle, color: "#DC2626", marginBottom: 4 }}>Delete account</p>
          <p style={{ fontSize: 13, color: "#75777E", margin: "0 0 10px" }}>
            Permanently deletes your login, your portfolio, its address and your uploaded files. Your site stops working right away. This can't be undone.
          </p>
          {!confirming ? (
            <button type="button" onClick={() => setConfirming(true)}
              style={{ fontSize: 13, fontWeight: 600, color: "#DC2626", background: "none", border: "1px solid rgba(220,38,38,.4)", borderRadius: 7, padding: "8px 14px", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
              data-testid="button-start-delete-account">
              <Trash2 size={13} /> Delete my account
            </button>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: 14, borderRadius: 9, border: "1px solid rgba(220,38,38,.3)", background: "rgba(220,38,38,.04)" }}>
              <div>
                <label htmlFor="delete-password" style={styles.labelStyle}>Your password</label>
                <input id="delete-password" type="password" autoComplete="current-password" value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(null); }} style={styles.inputStyle} />
              </div>
              <div>
                <label htmlFor="delete-confirm" style={styles.labelStyle}>Type DELETE to confirm</label>
                <input id="delete-confirm" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} style={styles.inputStyle} autoComplete="off" />
              </div>
              {error && <p role="alert" style={{ fontSize: 13, color: "#DC2626", margin: 0 }}>{error}</p>}
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" disabled={!canDelete} onClick={() => deleteMutation.mutate()}
                  style={{ fontSize: 13, fontWeight: 600, color: "#fff", background: "#DC2626", border: "none", borderRadius: 7, padding: "8px 14px", cursor: canDelete ? "pointer" : "not-allowed", opacity: canDelete ? 1 : 0.5 }}
                  data-testid="button-confirm-delete-account">
                  {deleteMutation.isPending ? "Deleting…" : "Permanently delete"}
                </button>
                <button type="button" onClick={() => { setConfirming(false); setPassword(""); setConfirmText(""); setError(null); }}
                  style={{ fontSize: 13, color: "#44474D", background: "none", border: "1px solid rgba(11,31,58,.14)", borderRadius: 7, padding: "8px 14px", cursor: "pointer" }}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface ManualPublicationRow {
  id: string;
  title: string;
  authorNames: string | null;
  journal: string | null;
  publicationYear: number | null;
  doi: string | null;
  url: string | null;
}

// Publications the researcher adds by DOI or by hand: new work OpenAlex hasn't
// picked up yet, or everything for researchers who aren't in OpenAlex at all.
function ManualPublicationsCard({ hasOpenalex, styles }: {
  hasOpenalex: boolean;
  styles: { cardStyle: React.CSSProperties; cardHeaderStyle: React.CSSProperties; cardTitleStyle: React.CSSProperties; cardDescStyle: React.CSSProperties; cardBodyStyle: React.CSSProperties; inputStyle: React.CSSProperties; labelStyle: React.CSSProperties };
}) {
  const { toast } = useToast();
  const [doi, setDoi] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [title, setTitle] = useState("");
  const [authors, setAuthors] = useState("");
  const [venue, setVenue] = useState("");
  const [year, setYear] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{ publications: ManualPublicationRow[] }>({
    queryKey: ["/api/researcher/manual-publications"],
  });
  const pubs = data?.publications ?? [];

  const add = useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const response = await fetch("/api/researcher/manual-publications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || "Couldn't add the publication");
      return result;
    },
    onSuccess: (result: any) => {
      setDoi(""); setTitle(""); setAuthors(""); setVenue(""); setYear(""); setLink(""); setError(null); setShowManual(false);
      toast({ title: "Publication added", description: result?.publication?.title });
      queryClient.invalidateQueries({ queryKey: ["/api/researcher/manual-publications"] });
    },
    onError: (err: Error) => setError(err.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/researcher/manual-publications/${id}`, { method: "DELETE", credentials: "include" });
      if (!response.ok) throw new Error("Couldn't remove the publication");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/researcher/manual-publications"] }),
    onError: (err: Error) => toast({ title: "Error", description: err.message, variant: "destructive" }),
  });

  const submitManual = () => {
    const parsedYear = year.trim() ? Number(year.trim()) : undefined;
    add.mutate({
      title: title.trim(),
      authorNames: authors.trim() || undefined,
      journal: venue.trim() || undefined,
      publicationYear: Number.isFinite(parsedYear) ? parsedYear : undefined,
      url: link.trim() || undefined,
    });
  };

  const smallBtn: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: "#fff", background: "#0B1F3A", border: "none", borderRadius: 7, padding: "8px 14px", cursor: "pointer" };

  return (
    <div style={styles.cardStyle} data-testid="card-manual-publications">
      <div style={styles.cardHeaderStyle}>
        <div style={styles.cardTitleStyle}><Plus size={17} style={{ color: "#B87A0A" }} /> Add publications</div>
        <div style={styles.cardDescStyle}>
          {hasOpenalex
            ? "Add work OpenAlex hasn't picked up yet. It appears on your portfolio alongside your synced publications."
            : "Not in OpenAlex yet? Add your publications by DOI or by hand and your portfolio can go live with them."}
        </div>
      </div>
      <div style={{ ...styles.cardBodyStyle, display: "flex", flexDirection: "column", gap: 14 }}>
        <div>
          <label htmlFor="manual-doi" style={styles.labelStyle}>DOI</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input id="manual-doi" value={doi} onChange={(e) => { setDoi(e.target.value); setError(null); }} placeholder="10.1038/nature12373 or https://doi.org/…"
              onKeyDown={(e) => { if (e.key === "Enter" && doi.trim()) { e.preventDefault(); add.mutate({ doi: doi.trim() }); } }}
              style={{ ...styles.inputStyle, flex: 1, minWidth: 0 }} data-testid="input-manual-doi" />
            <button type="button" disabled={!doi.trim() || add.isPending} onClick={() => add.mutate({ doi: doi.trim() })}
              style={{ ...smallBtn, opacity: !doi.trim() || add.isPending ? 0.5 : 1 }} data-testid="button-add-doi">
              {add.isPending && !showManual ? "Looking up…" : "Add"}
            </button>
          </div>
          <p style={{ fontSize: 12.5, color: "#75777E", margin: "6px 0 0" }}>
            We fill in the title, authors, venue and year for you.{" "}
            <button type="button" onClick={() => setShowManual(!showManual)} style={{ background: "none", border: "none", padding: 0, color: "#2563EB", textDecoration: "underline", cursor: "pointer", fontSize: 12.5 }}
              data-testid="button-toggle-manual">
              {showManual ? "Hide the form" : "No DOI? Add it by hand"}
            </button>
          </p>
        </div>

        {showManual && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: 14, borderRadius: 9, border: "1px solid rgba(11,31,58,.1)", background: "#F8F9FA" }}>
            <div>
              <label htmlFor="manual-title" style={styles.labelStyle}>Title</label>
              <input id="manual-title" value={title} onChange={(e) => setTitle(e.target.value)} style={styles.inputStyle} data-testid="input-manual-title" />
            </div>
            <div>
              <label htmlFor="manual-authors" style={styles.labelStyle}>Authors <span style={{ fontWeight: 400, color: "#75777E" }}>(optional)</span></label>
              <input id="manual-authors" value={authors} onChange={(e) => setAuthors(e.target.value)} placeholder="Jane Smith, Ali Hassan" style={styles.inputStyle} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 110px", gap: 10 }}>
              <div>
                <label htmlFor="manual-venue" style={styles.labelStyle}>Journal, conference or publisher <span style={{ fontWeight: 400, color: "#75777E" }}>(optional)</span></label>
                <input id="manual-venue" value={venue} onChange={(e) => setVenue(e.target.value)} style={styles.inputStyle} />
              </div>
              <div>
                <label htmlFor="manual-year" style={styles.labelStyle}>Year</label>
                <input id="manual-year" value={year} onChange={(e) => setYear(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} inputMode="numeric" placeholder="2026" style={styles.inputStyle} />
              </div>
            </div>
            <div>
              <label htmlFor="manual-link" style={styles.labelStyle}>Link <span style={{ fontWeight: 400, color: "#75777E" }}>(optional)</span></label>
              <input id="manual-link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" style={styles.inputStyle} />
            </div>
            <div>
              <button type="button" disabled={!title.trim() || add.isPending} onClick={submitManual}
                style={{ ...smallBtn, opacity: !title.trim() || add.isPending ? 0.5 : 1 }} data-testid="button-add-manual">
                {add.isPending && showManual ? "Adding…" : "Add publication"}
              </button>
            </div>
          </div>
        )}

        {error && <p role="alert" style={{ fontSize: 13, color: "#DC2626", margin: 0 }}>{error}</p>}

        {isLoading ? null : pubs.length > 0 && (
          <div>
            <p style={{ ...styles.labelStyle, marginBottom: 8 }}>You&rsquo;ve added {pubs.length}</p>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
              {pubs.map((pub) => (
                <li key={pub.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "10px 12px", background: "#F8F9FA", borderRadius: 8, border: "1px solid rgba(11,31,58,.08)" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: "#0B1F3A" }}>{pub.title}</div>
                    <div style={{ fontSize: 12, color: "#75777E" }}>
                      {[pub.journal, pub.publicationYear, pub.doi].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <button type="button" onClick={() => remove.mutate(pub.id)} disabled={remove.isPending}
                    style={{ fontSize: 12.5, color: "#DC2626", background: "none", border: "none", cursor: "pointer", padding: 0, flexShrink: 0 }}
                    aria-label={`Remove ${pub.title}`}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

// Extra OpenAlex author records merged into this profile.
function LinkedRecordsEditor({ primaryId, linkedIds }: { primaryId: string; linkedIds: string[] }) {
  const { toast } = useToast();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const response = await fetch("/api/researcher/linked-openalex-ids", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ids }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Couldn't update linked records");
      return data as { linkedOpenalexIds: string[] };
    },
    onSuccess: () => {
      setDraft("");
      setError(null);
      toast({ title: "Linked records updated", description: "Your publications are being refreshed. This can take a minute." });
      queryClient.invalidateQueries({ queryKey: ["/api/researcher/my-tenant"] });
    },
    onError: (err: Error) => setError(err.message),
  });

  const add = () => {
    const value = draft.trim();
    if (!value) return;
    mutation.mutate([...linkedIds, value]);
  };

  return (
    <div style={{ marginTop: 12 }} data-testid="linked-records">
      <p style={{ fontSize: 13, color: "#44474D", margin: "0 0 8px" }}>
        Missing papers? OpenAlex sometimes splits one person into several records. Find the other record with the
        search on the <a href="https://scholar.name/" target="_blank" rel="noopener noreferrer" style={{ color: "#2563EB" }}>Scholar.name homepage</a>,
        copy the ID at the end of its link (like A5012345678) and add it here. Its papers are merged into your portfolio.
      </p>
      {linkedIds.length > 0 && (
        <ul style={{ listStyle: "none", padding: 0, margin: "0 0 8px", display: "flex", flexDirection: "column", gap: 6 }}>
          {linkedIds.map((id) => (
            <li key={id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", background: "#F8F9FA", borderRadius: 8, border: "1px solid rgba(11,31,58,.08)" }}>
              <a href={`https://openalex.org/authors/${id}`} target="_blank" rel="noopener noreferrer" style={{ fontFamily: "monospace", fontSize: 12.5, color: "#0B1F3A", flex: 1 }}>{id}</a>
              <button type="button" disabled={mutation.isPending} onClick={() => mutation.mutate(linkedIds.filter((x) => x !== id))}
                style={{ fontSize: 12.5, color: "#DC2626", background: "none", border: "none", cursor: "pointer", padding: 0 }}
                aria-label={`Remove linked record ${id}`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {linkedIds.length < 5 && (
        <div style={{ display: "flex", gap: 8 }}>
          <input value={draft} onChange={(e) => { setDraft(e.target.value); setError(null); }} placeholder="A5012345678 or openalex.org link"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
            aria-label={`Add another OpenAlex record to ${primaryId}`}
            style={{ flex: 1, minWidth: 0, padding: "8px 12px", fontSize: 13.5, border: "1px solid rgba(11,31,58,.14)", borderRadius: 8, outline: "none" }}
            data-testid="input-linked-record" />
          <button type="button" onClick={add} disabled={!draft.trim() || mutation.isPending}
            style={{ fontSize: 13, fontWeight: 600, color: "#fff", background: "#0B1F3A", border: "none", borderRadius: 7, padding: "8px 14px", cursor: "pointer", opacity: !draft.trim() || mutation.isPending ? 0.5 : 1 }}
            data-testid="button-add-linked-record">
            {mutation.isPending ? "Saving…" : "Add record"}
          </button>
        </div>
      )}
      {error && <p role="alert" style={{ fontSize: 12.5, color: "#DC2626", margin: "6px 0 0" }}>{error}</p>}
    </div>
  );
}

// Lets the researcher rename their <name>.scholar.name address from Settings.
function SiteAddressSettings({ hostname }: { hostname: string }) {
  const { toast } = useToast();
  const currentSubdomain = hostname.endsWith(".scholar.name") ? hostname.slice(0, -".scholar.name".length) : null;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(currentSubdomain || "");
  const [status, setStatus] = useState<SiteAddressStatus>("idle");
  const [serverError, setServerError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (subdomain: string) => {
      const response = await fetch("/api/researcher/subdomain", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ subdomain }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Couldn't change your address");
      return data as { hostname: string; previousHostname: string | null };
    },
    onSuccess: (data) => {
      setEditing(false);
      toast({ title: "Site address updated", description: `Your portfolio is now at ${data.hostname}. The old address no longer works.` });
      queryClient.invalidateQueries({ queryKey: ["/api/researcher/my-tenant"] });
      // Signed in on the old address itself: that host no longer exists.
      if (data.previousHostname && window.location.hostname === data.previousHostname) {
        window.location.href = `https://${data.hostname}/dashboard`;
      }
    },
    onError: (error: Error) => setServerError(error.message),
  });

  if (!currentSubdomain) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "#F8F9FA", borderRadius: 9, border: "1px solid rgba(11,31,58,.08)" }}>
        <Globe size={15} style={{ color: "#44474D", flexShrink: 0 }} />
        <span style={{ fontSize: 14, fontWeight: 600, color: "#0B1F3A", flex: 1 }}>{hostname}</span>
        <a href={`https://${hostname}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: "#2563EB", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
          Visit Site <ExternalLink size={11} />
        </a>
      </div>
    );
  }

  if (!editing) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "#F8F9FA", borderRadius: 9, border: "1px solid rgba(11,31,58,.08)", flexWrap: "wrap" }}>
        <Globe size={15} style={{ color: "#44474D", flexShrink: 0 }} />
        <span style={{ fontSize: 14, fontWeight: 600, color: "#0B1F3A", flex: 1, wordBreak: "break-all" }}>{hostname}</span>
        <button type="button" onClick={() => { setValue(currentSubdomain); setServerError(null); setEditing(true); }}
          style={{ fontSize: 13, color: "#2563EB", background: "none", border: "none", cursor: "pointer", padding: 0, textDecoration: "underline" }}
          data-testid="button-change-site-address">
          Change
        </button>
        <a href={`https://${hostname}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: "#2563EB", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
          Visit Site <ExternalLink size={11} />
        </a>
      </div>
    );
  }

  const canSave = value !== currentSubdomain && (status === "available" || status === "error") && !mutation.isPending;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <SiteAddressField
        label="New site address"
        value={value}
        onChange={(next) => { setValue(next); setServerError(null); }}
        onStatusChange={setStatus}
        currentSubdomain={currentSubdomain}
        serverError={serverError}
      />
      <p style={{ fontSize: 12.5, color: "#75777E", margin: 0 }}>
        Links and QR codes that use the old address will stop working.
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" disabled={!canSave} onClick={() => mutation.mutate(value)}
          style={{ fontSize: 13, fontWeight: 600, color: "#fff", background: "#0B1F3A", border: "none", borderRadius: 7, padding: "8px 14px", cursor: canSave ? "pointer" : "not-allowed", opacity: canSave ? 1 : 0.5 }}
          data-testid="button-save-site-address">
          {mutation.isPending ? "Saving…" : "Save address"}
        </button>
        <button type="button" onClick={() => setEditing(false)}
          style={{ fontSize: 13, color: "#44474D", background: "none", border: "1px solid rgba(11,31,58,.14)", borderRadius: 7, padding: "8px 14px", cursor: "pointer" }}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export default function ResearcherDashboard() {
  const [, navigate] = useLocation();
  const { toast } = useToast();

  // Consolidated profile form (CODE-1: replaces 9 separate useState hooks)
  const [profileForm, setProfileForm] = useState<ProfileFormState>(emptyProfileForm);
  const updateField = useCallback(
    (field: keyof ProfileFormState, value: string) =>
      setProfileForm((prev) => ({ ...prev, [field]: value })),
    [],
  );

  const [openalexIdInput, setOpenalexIdInput] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // OpenAlex author search state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [showResults, setShowResults] = useState(false);
  const [selectedAuthor, setSelectedAuthor] = useState<AuthorSearchResult | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const cvInputRef = useRef<HTMLInputElement>(null);
  const [isPublic, setIsPublic] = useState(true);
  const [selectedThemeId, setSelectedThemeId] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  // Section editing
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionTitle, setSectionTitle] = useState("");
  const [sectionType, setSectionType] = useState("custom");
  const sectionEditorRef = useRef<SectionEditorHandle>(null);

  // ───── Queries ─────

  const { data: userData, isLoading: userLoading } = useQuery<{
    user: CurrentUser;
  }>({
    queryKey: ["/api/auth/me"],
  });

  const { data: tenantData, isLoading: tenantLoading } = useQuery<{
    tenant: TenantData;
  } | null>({
    queryKey: ["/api/researcher/my-tenant"],
    enabled: !!userData?.user,
    queryFn: async () => {
      const res = await fetch("/api/researcher/my-tenant", { credentials: "include" });
      if (res.status === 401 || res.status === 404) return null;
      if (!res.ok) throw new Error(`${res.status}`);
      return res.json();
    },
  });

  const {
    data: authorData,
    refetch: refetchAuthor,
  } = useQuery<OpenAlexAuthor>({
    queryKey: [
      "/api/openalex/author",
      tenantData?.tenant?.profile?.openalexId,
    ],
    enabled: !!tenantData?.tenant?.profile?.openalexId,
  });

  // authorData above is a LIVE OpenAlex fetch; the public profile shows the
  // last-synced snapshot instead, which can lag behind it by up to 30 days.
  // Fetching that same snapshot here lets the dashboard show what's actually
  // live on the public site, plus a delta, instead of numbers a visitor
  // can't currently see.
  const openalexIdForSyncedData = tenantData?.tenant?.profile?.openalexId;
  const { data: syncedProfileData } = useQuery<{ researcher: OpenAlexAuthor | null }>({
    queryKey: [`/api/researcher/${openalexIdForSyncedData}/data`],
    enabled: !!openalexIdForSyncedData,
  });
  const syncedCitedByCount = syncedProfileData?.researcher?.cited_by_count;
  const citationsDelta = (authorData?.cited_by_count != null && syncedCitedByCount != null)
    ? authorData.cited_by_count - syncedCitedByCount
    : null;

  const { data: themesData, isLoading: themesLoading, isError: themesError, refetch: refetchThemes } = useQuery<Theme[]>({
    queryKey: ["/api/themes"],
    enabled: activeTab === "settings",
  });

  const { data: analyticsSummary } = useQuery<{ totalViews: number; uniqueVisitors: number }>({
    queryKey: [`/api/analytics/${openalexIdForSyncedData}`],
    enabled: activeTab === "settings" && !!openalexIdForSyncedData,
  });

  const tenantHasAccess = tenantData?.tenant?.hasServiceAccess !== false;

  // PERF-1: Lazy-load per active tab
  const { data: publicationsData } = useQuery<{
    publications: Publication[];
  }>({
    queryKey: ["/api/researcher/publications"],
    enabled:
      tenantHasAccess &&
      !!tenantData?.tenant?.profile?.openalexId &&
      activeTab === "publications",
  });

  const { data: sectionsData } = useQuery<{ sections: ProfileSection[] }>({
    queryKey: ["/api/researcher/sections"],
    enabled: tenantHasAccess && !!tenantData?.tenant?.profile && activeTab === "sections",
  });

  const { data: syncLogsData, refetch: refetchSyncLogs } = useQuery<{
    logs: SyncLog[];
  }>({
    queryKey: ["/api/researcher/sync-logs"],
    enabled: tenantHasAccess && !!tenantData?.tenant?.profile && activeTab === "sync",
  });

  useEffect(() => {
    document.title = "Dashboard — Scholar.name";
  }, []);

  // ───── Populate form from server data ─────

  useEffect(() => {
    if (tenantData?.tenant?.profile) {
      const p = tenantData.tenant.profile;
      setProfileForm({
        displayName: p.displayName || "",
        title: p.title || "",
        currentPosition: p.currentPosition || "",
        currentAffiliation: p.currentAffiliation || "",
        currentAffiliationUrl: p.currentAffiliationUrl || "",
        email: p.email || "",
        bio: p.bio || "",
        websiteUrl: p.websiteUrl || "",
        twitterUrl: p.twitterUrl || "",
        linkedinUrl: p.linkedinUrl || "",
        googleScholarUrl: p.googleScholarUrl || "",
        orcidUrl: p.orcidUrl || "",
        researchGateUrl: p.researchGateUrl || "",
      });
      setOpenalexIdInput(p.openalexId || "");
      setIsPublic(p.isPublic !== false);
      setSelectedThemeId(p.selectedThemeId || null);
    }
  }, [tenantData]);

  // ───── OpenAlex name search ─────

  // Pre-fill OpenAlex connect card if user selected an author during signup
  useEffect(() => {
    if (tenantData !== undefined && !tenantData?.tenant?.profile?.openalexId) {
      const pending = localStorage.getItem("pendingOpenalexConnect");
      if (pending) {
        try {
          const parsed = JSON.parse(pending) as AuthorSearchResult;
          handleSelectAuthor(parsed);
        } catch {
          localStorage.removeItem("pendingOpenalexConnect");
        }
      }
    }
  }, [tenantData]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const { data: searchResults, isLoading: isSearching } = useQuery<SearchResponse>({
    queryKey: ["/api/openalex/autocomplete", debouncedQuery],
    queryFn: async () => {
      const response = await fetch(
        `/api/openalex/autocomplete?q=${encodeURIComponent(debouncedQuery)}`
      );
      if (!response.ok) throw new Error("Search failed");
      return response.json();
    },
    enabled: debouncedQuery.length >= 2,
  });

  const handleSelectAuthor = useCallback((author: AuthorSearchResult) => {
    setSelectedAuthor(author);
    setOpenalexIdInput(author.id);
    setSearchQuery("");
    setShowResults(false);
  }, []);

  // ───── Mutations ─────

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/auth/logout");
    },
    onSuccess: () => {
      queryClient.clear();
      try { localStorage.removeItem("pendingOpenalexConnect"); } catch { /* storage unavailable */ }
      navigate("/dashboard/login");
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: async (data: Partial<TenantProfile>) => {
      const response = await apiRequest(
        "PATCH",
        "/api/researcher/profile",
        data,
      );
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Saved!",
        description: "Your profile has been updated.",
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/my-tenant"],
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/researcher/sync");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Synced!",
        description:
          "Your profile data has been refreshed from OpenAlex.",
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/my-tenant"],
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/publications"],
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/sync-logs"],
      });
      refetchAuthor();
    },
    onError: (error: Error) => {
      toast({
        title: "Sync Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const connectOpenAlexMutation = useMutation({
    mutationFn: async (authorId: string) => {
      const response = await apiRequest(
        "PATCH",
        "/api/researcher/profile",
        { openalexId: authorId },
      );
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Profile Connected!",
        description: "Your OpenAlex profile has been linked. Syncing publications...",
      });
      setSelectedAuthor(null);
      localStorage.removeItem("pendingOpenalexConnect");
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/my-tenant"],
      });
      refetchAuthor();
      // Auto-trigger a sync after connecting
      syncMutation.mutate();
    },
    onError: (error: Error) => {
      toast({
        title: "Connection Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resendVerificationMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/auth/send-verification");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Verification email sent", description: "Check your inbox and click the link to verify your email." });
    },
    onError: () => {
      toast({ title: "Failed to send email", description: "Please try again later.", variant: "destructive" });
    },
  });

  const uploadPhotoMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("photo", file);
      const response = await fetch("/api/researcher/upload-photo", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to upload photo");
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Photo Updated!",
        description: "Your profile photo has been uploaded.",
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/my-tenant"],
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Upload Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const uploadCvMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("cv", file);
      const response = await fetch("/api/researcher/upload-cv", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to upload CV");
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "CV Uploaded!",
        description: "Your CV has been uploaded successfully.",
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/my-tenant"],
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Upload Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteCvMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("DELETE", "/api/researcher/cv");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "CV Removed",
        description: "Your CV has been removed from your profile.",
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/my-tenant"],
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: async (data: {
      currentPassword: string;
      newPassword: string;
    }) => {
      const response = await apiRequest("PATCH", "/api/auth/password", data);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Password Changed!",
        description: "Your password has been updated successfully.",
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const toggleFeaturedMutation = useMutation({
    mutationFn: async ({
      publicationId,
      isFeatured,
    }: {
      publicationId: string;
      isFeatured: boolean;
    }) => {
      const response = await apiRequest(
        "PATCH",
        `/api/researcher/publications/${publicationId}/feature`,
        { isFeatured },
      );
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/publications"],
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // FUNC-1: Fixed endpoint — server registers /upload-pdf not /pdf
  const uploadPubPdfMutation = useMutation({
    mutationFn: async ({
      publicationId,
      file,
    }: {
      publicationId: string;
      file: File;
    }) => {
      const formData = new FormData();
      formData.append("pdf", file);
      const response = await fetch(
        `/api/researcher/publications/${publicationId}/upload-pdf`,
        {
          method: "POST",
          body: formData,
          credentials: "include",
        },
      );
      if (!response.ok) throw new Error("Upload failed");
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "PDF uploaded",
        description: "Publication PDF has been saved.",
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/publications"],
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to upload PDF",
        variant: "destructive",
      });
    },
  });

  const deletePubPdfMutation = useMutation({
    mutationFn: async (publicationId: string) => {
      await apiRequest(
        "DELETE",
        `/api/researcher/publications/${publicationId}/pdf`,
      );
    },
    onSuccess: () => {
      toast({
        title: "PDF removed",
        description: "Publication PDF has been deleted.",
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/publications"],
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to remove PDF",
        variant: "destructive",
      });
    },
  });

  const createSectionMutation = useMutation({
    mutationFn: async (data: {
      title: string;
      content: string;
      sectionType: string;
    }) => {
      const response = await apiRequest(
        "POST",
        "/api/researcher/sections",
        data,
      );
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Section Created!",
        description: "Your new section has been added.",
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/sections"],
      });
      setSectionTitle("");
      setSectionType("custom");
      sectionEditorRef.current?.setContent({ type: "doc", content: [] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const updateSectionMutation = useMutation({
    mutationFn: async ({
      id,
      ...data
    }: {
      id: string;
      title?: string;
      content?: string;
      sectionType?: string;
      isVisible?: boolean;
    }) => {
      const response = await apiRequest(
        "PATCH",
        `/api/researcher/sections/${id}`,
        data,
      );
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Section Updated!",
        description: "Your changes have been saved.",
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/sections"],
      });
      setEditingSectionId(null);
      setSectionTitle("");
      sectionEditorRef.current?.setContent({ type: "doc", content: [] });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteSectionMutation = useMutation({
    mutationFn: async (sectionId: string) => {
      const response = await apiRequest(
        "DELETE",
        `/api/researcher/sections/${sectionId}`,
      );
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Section Deleted",
        description: "The section has been removed.",
      });
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/sections"],
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const reorderSectionsMutation = useMutation({
    mutationFn: async (sectionIds: string[]) => {
      const response = await apiRequest(
        "POST",
        "/api/researcher/sections/reorder",
        { sectionIds },
      );
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["/api/researcher/sections"],
      });
      toast({
        title: "Sections reordered",
        description: "Your section order has been saved.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // ───── Handlers ─────

  const handleSaveProfile = useCallback(async () => {
    setIsSaving(true);
    try {
      await updateProfileMutation.mutateAsync({
        displayName: profileForm.displayName || null,
        title: profileForm.title || null,
        currentPosition: profileForm.currentPosition || null,
        currentAffiliation: profileForm.currentAffiliation || null,
        currentAffiliationUrl: profileForm.currentAffiliationUrl || null,
        email: profileForm.email || null,
        bio: profileForm.bio || null,
        websiteUrl: profileForm.websiteUrl || null,
        twitterUrl: profileForm.twitterUrl || null,
        linkedinUrl: profileForm.linkedinUrl || null,
        googleScholarUrl: profileForm.googleScholarUrl || null,
        orcidUrl: profileForm.orcidUrl || null,
        researchGateUrl: profileForm.researchGateUrl || null,
      } as Partial<TenantProfile>);
    } finally {
      setIsSaving(false);
    }
  }, [profileForm, updateProfileMutation]);

  const handlePhotoUpload = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) {
        if (file.size > 5 * 1024 * 1024) {
          toast({
            title: "File too large",
            description: "Please choose an image under 5MB",
            variant: "destructive",
          });
          return;
        }
        uploadPhotoMutation.mutate(file);
      }
    },
    [toast, uploadPhotoMutation],
  );

  const handleCvUpload = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) {
        if (file.size > 10 * 1024 * 1024) {
          toast({
            title: "File too large",
            description: "Please choose a document under 10MB",
            variant: "destructive",
          });
          return;
        }
        uploadCvMutation.mutate(file);
      }
    },
    [toast, uploadCvMutation],
  );

  const handlePasswordChange = useCallback(() => {
    if (newPassword !== confirmPassword) {
      toast({
        title: "Passwords don't match",
        description: "New password and confirmation must match",
        variant: "destructive",
      });
      return;
    }
    if (newPassword.length < 8) {
      toast({
        title: "Password too short",
        description: "Password must be at least 8 characters",
        variant: "destructive",
      });
      return;
    }
    changePasswordMutation.mutate({ currentPassword, newPassword });
  }, [
    currentPassword,
    newPassword,
    confirmPassword,
    toast,
    changePasswordMutation,
  ]);

  const handlePrivacyToggle = useCallback(
    async (newValue: boolean) => {
      setIsPublic(newValue);
      try {
        await updateProfileMutation.mutateAsync({ isPublic: newValue });
      } catch {
        setIsPublic(!newValue);
      }
    },
    [updateProfileMutation],
  );

  const handleThemeChange = useCallback(
    async (themeId: string) => {
      setSelectedThemeId(themeId);
      try {
        await updateProfileMutation.mutateAsync({
          selectedThemeId: themeId,
        });
      } catch {
        setSelectedThemeId(
          tenantData?.tenant?.profile?.selectedThemeId || null,
        );
      }
    },
    [updateProfileMutation, tenantData],
  );

  // Seeds the Tiptap editor when switching which section is being edited.
  // Deliberately an effect (runs after commit) rather than called directly
  // inside the "Edit" button's click handler — calling editor.commands.setContent()
  // synchronously alongside this component's own setState calls triggered a
  // "Cannot update a component while rendering a different component" warning.
  useEffect(() => {
    if (!editingSectionId) return;
    const section = sectionsData?.sections?.find((s) => s.id === editingSectionId);
    if (section) {
      sectionEditorRef.current?.setContent(parseSectionContentForEditing(section.content));
    }
  }, [editingSectionId, sectionsData?.sections]);

  const sectionDragSensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleSectionDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const sections = sectionsData?.sections || [];
      const oldIndex = sections.findIndex((s) => s.id === active.id);
      const newIndex = sections.findIndex((s) => s.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return;
      const reordered = arrayMove(sections, oldIndex, newIndex);
      reorderSectionsMutation.mutate(reordered.map((item) => item.id));
    },
    [reorderSectionsMutation, sectionsData?.sections],
  );

  // ───── Style constants ─────

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: "10px 13px", fontSize: 14, fontFamily: "inherit",
    borderRadius: 9, border: "1px solid rgba(11,31,58,.14)", outline: "none",
    color: "#171C1F", background: "#fff", boxSizing: "border-box",
    transition: "border-color .15s",
  };

  const cardStyle: React.CSSProperties = {
    background: "#fff", borderRadius: 14, border: "1px solid rgba(11,31,58,.08)",
    overflow: "hidden",
  };

  const cardHeaderStyle: React.CSSProperties = {
    padding: "20px 24px 16px", borderBottom: "1px solid rgba(11,31,58,.06)",
  };

  const cardBodyStyle: React.CSSProperties = { padding: "20px 24px" };

  const cardTitleStyle: React.CSSProperties = {
    fontFamily: "'Newsreader', serif", fontSize: 18, fontWeight: 500,
    color: "#0B1F3A", display: "flex", alignItems: "center", gap: 8, margin: 0,
  };

  const cardDescStyle: React.CSSProperties = {
    fontSize: 13.5, color: "#75777E", marginTop: 4,
  };

  const labelStyle: React.CSSProperties = {
    fontSize: 13, color: "#0B1F3A", fontWeight: 500,
    display: "block", marginBottom: 6,
  };

  const btnPrimary = (disabled?: boolean): React.CSSProperties => ({
    display: "inline-flex", alignItems: "center", gap: 6,
    padding: "10px 18px",
    background: disabled ? "rgba(255,199,46,.45)" : "#FFC72E",
    color: "#6F5400", border: "none", borderRadius: 9, fontSize: 14,
    fontWeight: 700, fontFamily: "inherit",
    cursor: disabled ? "not-allowed" : "pointer",
  });

  const btnGhost = (disabled?: boolean): React.CSSProperties => ({
    display: "inline-flex", alignItems: "center", gap: 6,
    padding: "9px 16px", background: "#fff", color: "#44474D",
    border: "1px solid rgba(11,31,58,.14)", borderRadius: 9, fontSize: 13.5,
    fontFamily: "inherit", cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.5 : 1,
  });

  const btnIcon = (danger?: boolean): React.CSSProperties => ({
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    width: 32, height: 32, background: "transparent",
    color: danger ? "#EF4444" : "#44474D",
    border: "none", borderRadius: 7, cursor: "pointer",
  });

  const chip = (color?: "green" | "amber" | "red" | "blue"): React.CSSProperties => {
    const map = {
      green: { background: "rgba(5,150,105,.1)", border: "1px solid rgba(5,150,105,.2)", color: "#065f46" },
      amber: { background: "rgba(245,158,11,.1)", border: "1px solid rgba(245,158,11,.2)", color: "#92400e" },
      red: { background: "rgba(239,68,68,.1)", border: "1px solid rgba(239,68,68,.2)", color: "#b91c1c" },
      blue: { background: "rgba(37,99,235,.1)", border: "1px solid rgba(37,99,235,.2)", color: "#1d4ed8" },
    };
    const base: React.CSSProperties = {
      display: "inline-flex", alignItems: "center",
      padding: "3px 10px", borderRadius: 99, fontSize: 12, fontWeight: 500,
    };
    return color ? { ...base, ...map[color] } : {
      ...base,
      background: "rgba(11,31,58,.06)", border: "1px solid rgba(11,31,58,.1)", color: "#44474D",
    };
  };

  // ───── Loading / Auth guard ─────

  if (userLoading || tenantLoading) {
    return (
      <div style={{ minHeight: "100vh", background: "#F0F4F8", padding: "32px 24px" }}>
        <div style={{ maxWidth: 860, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ height: 72, borderRadius: 14, background: "rgba(11,31,58,.06)", animation: "pulse 2s infinite" }} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }}>
            {[1,2,3].map(i => (
              <div key={i} style={{ height: 100, borderRadius: 14, background: "rgba(11,31,58,.06)", animation: "pulse 2s infinite" }} />
            ))}
          </div>
          <div style={{ height: 400, borderRadius: 14, background: "rgba(11,31,58,.06)", animation: "pulse 2s infinite" }} />
        </div>
      </div>
    );
  }

  if (!userData?.user) {
    navigate("/dashboard/login");
    return null;
  }

  if (!tenantLoading && !tenantData?.tenant) {
    return (
      <div style={{ minHeight: "100vh", background: "#F0F4F8", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 24px" }}>
        <div style={{ maxWidth: 440, width: "100%", ...cardStyle, padding: "48px 40px", textAlign: "center" }}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "rgba(11,31,58,.08)", display: "grid", placeItems: "center", margin: "0 auto 20px" }}>
            <BookOpen size={28} style={{ color: "#0B1F3A" }} />
          </div>
          <h1 style={{ fontFamily: "'Newsreader', serif", fontSize: 24, fontWeight: 500, color: "#0B1F3A", margin: "0 0 10px" }}>
            Activate your portfolio
          </h1>
          <p style={{ fontSize: 15, color: "#44474D", lineHeight: 1.6, margin: "0 0 28px" }}>
            Choose a plan to publish your Scholar.name portfolio and start showcasing your research.
          </p>
          <a href="/pricing" style={{ ...btnPrimary(), display: "inline-flex", textDecoration: "none" }}>
            View plans &amp; pricing
          </a>
        </div>
      </div>
    );
  }

  const tenant = tenantData?.tenant;
  const upgradeUrl = "/checkout?plan=starter&billing=monthly";
  const serviceLocked = tenant?.hasServiceAccess === false;
  const serviceLockedMessage = tenant?.accessMessage || "Choose a plan to reactivate your portfolio tools.";
  const profile = tenant?.profile;
  const primaryDomain =
    tenant?.domains?.find((d) => d.isPrimary) || tenant?.domains?.[0];

  // ───── Tab definitions ─────
  const tabs = [
    { value: "profile", icon: User, label: "Profile" },
    { value: "publications", icon: BookOpen, label: "Publications" },
    { value: "sections", icon: FileText, label: "Sections" },
    { value: "sync", icon: History, label: "Sync" },
    { value: "settings", icon: Settings, label: "Settings" },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "#F0F4F8", display: "flex", flexDirection: "column" }}>

      {/* ═══════ Header ═══════ */}
      <header style={{ background: "#fff", borderBottom: "1px solid rgba(11,31,58,.08)", position: "sticky", top: 0, zIndex: 50 }}>
        <div style={{ maxWidth: 900, margin: "0 auto", padding: "0 24px", height: 60, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {/* Logo */}
          <a href="/" style={{ display: "flex", alignItems: "center", gap: 8, textDecoration: "none" }}>
            <span style={{ width: 32, height: 32, borderRadius: 8, background: "#0B1F3A", display: "grid", placeItems: "center", flexShrink: 0 }}>
              <BookOpen size={16} style={{ color: "#FFC72E" }} />
            </span>
            <span style={{ fontFamily: "'Newsreader', serif", fontSize: 18, fontWeight: 500, color: "#0B1F3A", letterSpacing: "-0.01em" }}>
              Scholar<span style={{ color: "#FFC72E" }}>.name</span>
            </span>
          </a>

          {/* Right side */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {primaryDomain && (
              <a
                href={`https://${primaryDomain.hostname}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: "none" }}
                className="dash-domain-link"
              >
                <Globe size={14} />
                {primaryDomain.hostname}
                <ExternalLink size={11} />
              </a>
            )}
            <style>{`
              @media (min-width: 640px) {
                .dash-domain-link { display: inline-flex !important; align-items: center; gap: 5px; font-size: 13px; color: #75777E; text-decoration: none; padding: 6px 10px; border-radius: 7px; border: 1px solid rgba(11,31,58,.1); }
                .dash-domain-link:hover { border-color: rgba(11,31,58,.2); color: #44474D; }
              }
            `}</style>
            <button
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              data-testid="button-logout"
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", background: "transparent", color: "#44474D", border: "1px solid rgba(11,31,58,.12)", borderRadius: 8, fontSize: 13.5, fontFamily: "inherit", cursor: "pointer" }}
            >
              <LogOut size={14} />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Email verification banner */}
      {userData.user && !userData.user.emailVerifiedAt && (
        <div style={{ background: "#FFF8E1", borderBottom: "1px solid #FFD600", padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
          <span style={{ fontSize: 14, color: "#5D4037" }}>
            ✉️ Please verify your email address. Your portfolio can't go public until you do.
          </span>
          <button
            onClick={() => resendVerificationMutation.mutate()}
            disabled={resendVerificationMutation.isPending}
            style={{ fontSize: 13, fontWeight: 600, color: "#0B1F3A", background: "transparent", border: "1px solid #0B1F3A", borderRadius: 6, padding: "3px 12px", cursor: "pointer" }}
          >
            {resendVerificationMutation.isPending ? "Sending…" : "Resend verification email"}
          </button>
        </div>
      )}

      {/* Ownership review banner */}
      {tenant && tenant.claimApproved === false && userData.user?.emailVerifiedAt && (
        <div style={{ background: "rgba(11,31,58,.05)", borderBottom: "1px solid rgba(11,31,58,.12)", padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
          <span style={{ fontSize: 14, color: "#0B1F3A" }}>
            🔎 We're confirming you're the researcher on this profile. You can keep editing, and your portfolio goes public as soon as it's approved. We'll email you.
          </span>
        </div>
      )}

      {/* Trial countdown banner */}
      {tenant?.plan === "free" && tenant?.trialEndsAt && (() => {
        const trialEnd = new Date(tenant.trialEndsAt!);
        const now = new Date();
        const daysLeft = Math.ceil((trialEnd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        if (daysLeft <= 0) {
          return (
            <div style={{ background: "#FFF3E0", borderBottom: "1px solid #FF9800", padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ fontSize: 14, color: "#E65100", fontWeight: 600 }}>
                🔔 Your free trial has ended. Choose a plan to keep your portfolio live.
              </span>
              <button
                onClick={() => { window.scrollTo(0, 0); navigate(upgradeUrl); }}
                style={{ fontSize: 13, fontWeight: 600, color: "#fff", background: "#E65100", border: "none", borderRadius: 6, padding: "4px 14px", cursor: "pointer" }}
              >
                Choose a plan →
              </button>
            </div>
          );
        }
        if (daysLeft <= 7) {
          return (
            <div style={{ background: "#FFF8E1", borderBottom: "1px solid #FFC72E", padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ fontSize: 14, color: "#5D4037" }}>
                ⏳ <strong>{daysLeft} day{daysLeft !== 1 ? "s" : ""}</strong> left in your free trial.
              </span>
              <button
                onClick={() => { window.scrollTo(0, 0); navigate(upgradeUrl); }}
                style={{ fontSize: 13, fontWeight: 600, color: "#0B1F3A", background: "#FFC72E", border: "none", borderRadius: 6, padding: "4px 14px", cursor: "pointer" }}
              >
                Upgrade now →
              </button>
            </div>
          );
        }
        return (
          <div style={{ background: "rgba(11,31,58,.04)", borderBottom: "1px solid rgba(11,31,58,.08)", padding: "8px 16px", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 13, color: "#44474D" }}>
              🎉 Free trial active — <strong>{daysLeft} days</strong> remaining.
            </span>
            <button
              onClick={() => { window.scrollTo(0, 0); navigate(upgradeUrl); }}
              style={{ fontSize: 12, color: "#0B1F3A", background: "transparent", border: "1px solid rgba(11,31,58,.25)", borderRadius: 5, padding: "2px 10px", cursor: "pointer" }}
            >
              Upgrade
            </button>
          </div>
        );
      })()}

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-8 space-y-8">
        {/* ═══════ Personalized Greeting ═══════ */}
        <div>
          <h2 style={{ fontFamily: "'Newsreader', serif", fontSize: "clamp(22px,3vw,30px)", fontWeight: 500, color: "#0B1F3A", margin: "0 0 4px", letterSpacing: "-0.01em" }}>
            Welcome back,{" "}
            <em>
              {userData.user.firstName
                ? titleCaseName(userData.user.firstName)
                : titleCaseName(profile?.displayName?.split(" ")[0]) || "there"}.
            </em>
          </h2>
          <p style={{ fontSize: 14, color: "#75777E", margin: 0 }}>
            {authorData?.cited_by_count
              ? `Your portfolio has ${authorData.cited_by_count.toLocaleString()} total citations across ${authorData.works_count?.toLocaleString() || "your"} publications.`
            : "Your research portfolio is ready to grow."}
          </p>
        </div>

        {serviceLocked ? (
          <div style={{ ...cardStyle, border: "1px solid rgba(239,68,68,.18)" }}>
            <div style={{ ...cardHeaderStyle, background: "rgba(239,68,68,.06)" }}>
              <div style={cardTitleStyle}>
                <Lock size={17} style={{ color: "#b91c1c" }} />
                Portfolio tools are locked
              </div>
              <div style={cardDescStyle}>
                {serviceLockedMessage}
              </div>
            </div>
            <div style={{ ...cardBodyStyle, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
              <div>
                <p style={{ fontSize: 14, fontWeight: 600, color: "#0B1F3A", margin: "0 0 4px" }}>
                  Upgrade to continue managing your profile.
                </p>
                <p style={{ fontSize: 13, color: "#75777E", margin: 0 }}>
                  Profile editing, sync, publications, CV uploads, themes, QR code, and sharing tools reactivate after payment.
                </p>
              </div>
              <button onClick={() => navigate(upgradeUrl)} style={btnPrimary()}>
                Choose a plan
              </button>
            </div>
          </div>
        ) : (
          <>
        {/* ═══════ Profile Completion Card ═══════ */}
        {(() => {
          const steps = [
            { done: !!profile?.openalexId, label: "Connect OpenAlex", tab: "profile", anchor: "openalex" },
            { done: !!profile?.bio, label: "Write your bio", tab: "profile" },
            { done: !!profile?.profileImageUrl, label: "Upload a photo", tab: "profile" },
            { done: !!profile?.selectedThemeId, label: "Choose a theme", tab: "settings" },
          ];
          const score = Math.round((steps.filter((s) => s.done).length / steps.length) * 100);
          const nextStep = steps.find((s) => !s.done);
          return (
            <div style={{ background: "#fff", borderRadius: 12, border: "1px solid rgba(11,31,58,.08)", padding: "16px 20px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontSize: 12, letterSpacing: ".12em", textTransform: "uppercase", color: "#75777E", fontWeight: 600 }}>Profile Completion</span>
                <span style={{ fontFamily: "'Newsreader', serif", fontSize: 18, fontWeight: 600, color: "#0B1F3A" }}>{score}%</span>
              </div>
              <div style={{ height: 6, borderRadius: 99, background: "rgba(11,31,58,.08)", overflow: "hidden", marginBottom: 8 }}>
                <div style={{ height: "100%", borderRadius: 99, background: "#FFC72E", width: `${score}%`, transition: "width .5s ease" }} />
              </div>
              {score < 100 && nextStep ? (
                <p style={{ fontSize: 13, color: "#75777E", margin: 0 }}>
                  Next:{" "}
                  <button
                    onClick={() => {
                      setActiveTab(nextStep.tab);
                      if (nextStep.anchor) {
                        setTimeout(() => document.getElementById(nextStep.anchor!)?.scrollIntoView({ behavior: "smooth" }), 50);
                      } else {
                        window.scrollTo(0, 0);
                      }
                    }}
                    style={{ color: "#0B1F3A", fontWeight: 600, textDecoration: "none", background: "none", border: "none", padding: 0, cursor: "pointer", font: "inherit" }}
                  >
                    {nextStep.label}
                  </button>
                  {" "}→ reach {Math.min(score + 25, 100)}%
                </p>
              ) : score === 100 ? (
                <p style={{ fontSize: 13, color: "#059669", fontWeight: 600, margin: 0 }}>Profile complete ✓</p>
              ) : null}
            </div>
          );
        })()}

        {/* ═══════ OpenAlex Connect OR Stats ═══════ */}
        {!profile?.openalexId ? (
          <div style={cardStyle} id="openalex">
            <div style={{ ...cardHeaderStyle, background: "rgba(251,191,36,.06)" }}>
              <div style={{ ...cardTitleStyle, fontSize: 17 }}>
                <Search size={17} style={{ color: "#B87A0A" }} />
                Connect Your OpenAlex Profile
              </div>
              <div style={cardDescStyle}>
                Search for your name to find and connect your OpenAlex author profile. This will import your publications, citations, and research topics automatically.
              </div>
            </div>
            <div style={cardBodyStyle}>
              {/* Name search */}
              <div style={{ position: "relative", marginBottom: 16 }} ref={searchRef}>
                <div style={{ position: "relative" }}>
                  <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#75777E", pointerEvents: "none" }} />
                  <input
                    type="text"
                    placeholder="Name, institution or ORCID iD"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setShowResults(true); setSelectedAuthor(null); }}
                    onFocus={() => setShowResults(true)}
                    style={{ ...inputStyle, paddingLeft: 36 }}
                    data-testid="input-openalex-search"
                  />
                </div>

                {/* Dropdown results */}
                {showResults && debouncedQuery.length >= 2 && (
                  <div style={{ position: "absolute", zIndex: 50, width: "100%", marginTop: 4, background: "#fff", border: "1px solid rgba(11,31,58,.12)", borderRadius: 10, boxShadow: "0 8px 24px -8px rgba(11,31,58,.15)", maxHeight: 260, overflowY: "auto" }}>
                    {isSearching ? (
                      <div style={{ padding: "16px", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 13.5, color: "#75777E" }}>
                        <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />
                        Searching...
                      </div>
                    ) : searchResults?.results?.length ? (
                      searchResults.results.map((author) => (
                        <button
                          key={author.id}
                          style={{ width: "100%", textAlign: "left", padding: "12px 16px", background: "none", border: "none", borderBottom: "1px solid rgba(11,31,58,.06)", cursor: "pointer", fontFamily: "inherit" }}
                          onMouseEnter={e => (e.currentTarget.style.background = "#F8F9FA")}
                          onMouseLeave={e => (e.currentTarget.style.background = "none")}
                          onClick={() => handleSelectAuthor(author)}
                        >
                          <p style={{ fontSize: 14, fontWeight: 600, color: "#0B1F3A", margin: "0 0 2px" }}>{author.display_name}</p>
                          <p style={{ fontSize: 12.5, color: "#75777E", margin: "0 0 2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{author.hint}</p>
                          <p style={{ fontSize: 12, color: "#75777E", margin: 0 }}>
                            {author.works_count.toLocaleString()} works &middot; {author.cited_by_count.toLocaleString()} citations
                          </p>
                        </button>
                      ))
                    ) : (
                      <div style={{ padding: "16px", fontSize: 13.5, color: "#75777E", textAlign: "center" }}>
                        No researchers found for &ldquo;{debouncedQuery}&rdquo;
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Selected author card */}
              {selectedAuthor && (
                <div style={{ border: "1px solid rgba(11,31,58,.1)", borderRadius: 10, padding: "16px", background: "#F8F9FA", marginBottom: 12 }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                    <div style={{ width: 40, height: 40, borderRadius: "50%", background: "rgba(11,31,58,.08)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                      <BookOpen size={18} style={{ color: "#0B1F3A" }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 15, fontWeight: 600, color: "#0B1F3A", margin: "0 0 2px" }}>{selectedAuthor.display_name}</p>
                      <p style={{ fontSize: 13, color: "#75777E", margin: "0 0 6px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{selectedAuthor.hint}</p>
                      <div style={{ display: "flex", gap: 12, fontSize: 12.5, color: "#75777E" }}>
                        <span>{selectedAuthor.works_count.toLocaleString()} works</span>
                        <span>{selectedAuthor.cited_by_count.toLocaleString()} citations</span>
                      </div>
                    </div>
                    <button
                      onClick={() => connectOpenAlexMutation.mutate(selectedAuthor.id)}
                      disabled={connectOpenAlexMutation.isPending}
                      style={btnPrimary(connectOpenAlexMutation.isPending)}
                      data-testid="button-connect-openalex"
                    >
                      {connectOpenAlexMutation.isPending ? (
                        <><Loader2 size={13} style={{ animation: "spin 1s linear infinite" }} /> Connecting…</>
                      ) : "Connect"}
                    </button>
                  </div>
                </div>
              )}

              {!selectedAuthor && (
                <p style={{ fontSize: 13.5, color: "#75777E" }}>
                  Type your name above to search OpenAlex&apos;s database of researchers and their publications.
                </p>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Stats Cards */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12 }} className="dash-stats-grid">
              <style>{`@media (max-width: 560px) { .dash-stats-grid { grid-template-columns: 1fr !important; } }`}</style>
              {[
                { label: "Publications", value: (syncedProfileData?.researcher?.works_count ?? authorData?.works_count)?.toLocaleString() || "—", icon: BookOpen, iconBg: "rgba(37,99,235,.1)", iconColor: "#2563EB" },
                { label: "Citations", value: (syncedCitedByCount ?? authorData?.cited_by_count)?.toLocaleString() || "—", icon: BarChart3, iconBg: "rgba(5,150,105,.1)", iconColor: "#059669" },
                { label: "Status", value: tenant?.status === "active" ? "Live" : "Pending", icon: Award, iconBg: "rgba(139,92,246,.1)", iconColor: "#7c3aed" },
              ].map(({ label, value, icon: Icon, iconBg, iconColor }) => (
                <div key={label} style={{ background: "#fff", borderRadius: 14, border: "1px solid rgba(11,31,58,.08)", padding: "20px 20px" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <p style={{ fontSize: 13, color: "#75777E", margin: "0 0 4px" }}>{label}</p>
                      {label === "Status" ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          {tenant?.status === "active"
                            ? <><CheckCircle size={18} style={{ color: "#059669" }} /><span style={{ fontSize: 18, fontWeight: 600, color: "#059669", fontFamily: "'Newsreader', serif" }}>Live</span></>
                            : <><AlertCircle size={18} style={{ color: "#d97706" }} /><span style={{ fontSize: 18, fontWeight: 600, color: "#d97706", fontFamily: "'Newsreader', serif" }}>Pending</span></>
                          }
                        </div>
                      ) : (
                        <p style={{ fontFamily: "'Newsreader', serif", fontSize: 28, fontWeight: 600, color: "#0B1F3A", margin: 0 }}>{value}</p>
                      )}
                    </div>
                    <div style={{ width: 44, height: 44, borderRadius: 11, background: iconBg, display: "grid", placeItems: "center" }}>
                      <Icon size={22} style={{ color: iconColor }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {citationsDelta !== null && citationsDelta > 0 && (
              <p style={{ fontSize: 13, color: "#B87A0A", margin: "-8px 0 0", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <RefreshCw size={13} />
                OpenAlex has {citationsDelta.toLocaleString()} more citation{citationsDelta === 1 ? "" : "s"} than your public profile shows.
                <button
                  onClick={() => setActiveTab("sync")}
                  style={{ color: "#0B1F3A", fontWeight: 600, background: "none", border: "none", padding: 0, cursor: "pointer", textDecoration: "underline", font: "inherit" }}
                >
                  Sync now →
                </button>
              </p>
            )}

            {/* OpenAlex Badge Bar */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ ...chip(), fontFamily: "monospace", fontSize: 11.5 }}>
                  {profile.openalexId}
                </span>
                {profile.lastSyncedAt && (
                  <span style={{ fontSize: 12.5, color: "#75777E" }}>
                    Last synced: {new Date(profile.lastSyncedAt).toLocaleDateString()}
                  </span>
                )}
              </div>
              <button
                onClick={() => syncMutation.mutate()}
                disabled={syncMutation.isPending}
                style={btnGhost(syncMutation.isPending)}
                data-testid="button-sync"
              >
                <RefreshCw size={13} style={{ animation: syncMutation.isPending ? "spin 1s linear infinite" : "none" }} />
                Refresh Data
              </button>
            </div>
          </>
        )}

        {/* ═══════ Tabs ═══════ */}
        <div>
          {/* Tab bar */}
          <div style={{ borderBottom: "1px solid rgba(11,31,58,.1)", marginBottom: 0, overflowX: "auto" }}>
            <div style={{ display: "flex", gap: 0, minWidth: "max-content" }}>
              {tabs.map(({ value, icon: Icon, label }) => (
                <button
                  key={value}
                  onClick={() => setActiveTab(value)}
                  data-testid={`tab-${value}`}
                  style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "12px 20px",
                    background: "none", border: "none",
                    borderBottom: activeTab === value ? "2px solid #FFC72E" : "2px solid transparent",
                    color: activeTab === value ? "#0B1F3A" : "#75777E",
                    fontSize: 14, fontWeight: activeTab === value ? 600 : 400,
                    fontFamily: "inherit", cursor: "pointer", flexShrink: 0, transition: "color .15s",
                  }}
                >
                  <Icon size={15} />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* ═══════ Profile Tab ═══════ */}
          {activeTab === "profile" && (
            <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Photo Upload */}
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}><Camera size={17} style={{ color: "#B87A0A" }} /> Profile Photo</div>
                  <div style={cardDescStyle}>Upload a professional photo to personalize your portfolio</div>
                </div>
                <div style={cardBodyStyle}>
                  <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                    <div style={{ position: "relative", flexShrink: 0 }}>
                      {profile?.profileImageUrl ? (
                        <img src={profile.profileImageUrl} alt="Your profile photo" style={{ width: 88, height: 88, borderRadius: "50%", objectFit: "cover", border: "3px solid rgba(11,31,58,.08)" }} />
                      ) : (
                        <div style={{ width: 88, height: 88, borderRadius: "50%", background: "#0B1F3A", display: "grid", placeItems: "center" }}>
                          <User size={36} style={{ color: "#FFC72E" }} />
                        </div>
                      )}
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadPhotoMutation.isPending}
                        style={{ position: "absolute", bottom: 0, right: 0, width: 28, height: 28, background: "#fff", borderRadius: "50%", border: "1px solid rgba(11,31,58,.14)", display: "grid", placeItems: "center", cursor: "pointer", boxShadow: "0 2px 6px rgba(0,0,0,.1)" }}
                        aria-label="Change profile photo"
                        data-testid="button-change-photo"
                      >
                        <Camera size={13} style={{ color: "#44474D" }} />
                      </button>
                    </div>
                    <div>
                      <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" aria-label="Upload profile photo" data-testid="input-photo-file" style={{ display: "none" }} />
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadPhotoMutation.isPending}
                        style={btnGhost(uploadPhotoMutation.isPending)}
                        data-testid="button-upload-photo"
                      >
                        <Upload size={13} />
                        {uploadPhotoMutation.isPending ? "Uploading…" : "Upload Photo"}
                      </button>
                      <p style={{ fontSize: 12.5, color: "#75777E", marginTop: 8 }}>JPG, PNG or GIF. Max 5MB.</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Profile Information */}
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}><User size={17} style={{ color: "#B87A0A" }} /> Profile Information</div>
                  <div style={cardDescStyle}>Customize how your name and biography appear on your portfolio</div>
                </div>
                <div style={{ ...cardBodyStyle, display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <label htmlFor="display-name" style={labelStyle}>Display Name</label>
                    <input
                      id="display-name"
                      value={profileForm.displayName}
                      onChange={(e) => updateField("displayName", e.target.value)}
                      placeholder={authorData?.display_name || "Your Name"}
                      style={inputStyle}
                      data-testid="input-display-name"
                      onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                      onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                    />
                    <p style={{ fontSize: 12.5, color: "#75777E", marginTop: 5 }}>Leave blank to use your name from OpenAlex</p>
                  </div>
                  <div>
                    <label htmlFor="professional-title" style={labelStyle}>Professional Title</label>
                    <input
                      id="professional-title"
                      value={profileForm.title}
                      onChange={(e) => updateField("title", e.target.value)}
                      placeholder="e.g., Associate Professor of Computer Science"
                      style={inputStyle}
                      data-testid="input-title"
                      onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                      onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                    />
                  </div>
                  <div>
                    <label htmlFor="current-position" style={labelStyle}>Current Position</label>
                    <input
                      id="current-position"
                      value={profileForm.currentPosition}
                      onChange={(e) => updateField("currentPosition", e.target.value)}
                      placeholder="e.g., Department Chair or Principal Investigator"
                      style={inputStyle}
                      data-testid="input-current-position"
                      onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                      onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                    />
                  </div>
                  <div className="profile-affiliation-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    <style>{`@media (max-width: 560px) { .profile-affiliation-grid { grid-template-columns: 1fr !important; } }`}</style>
                    <div>
                      <label htmlFor="current-affiliation" style={labelStyle}>Current Affiliation</label>
                      <input
                        id="current-affiliation"
                        value={profileForm.currentAffiliation}
                        onChange={(e) => updateField("currentAffiliation", e.target.value)}
                        placeholder="e.g., University of Cambridge"
                        style={inputStyle}
                        data-testid="input-current-affiliation"
                        onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                        onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                      />
                    </div>
                    <div>
                      <label htmlFor="current-affiliation-url" style={labelStyle}>Affiliation Website</label>
                      <input
                        id="current-affiliation-url"
                        type="url"
                        value={profileForm.currentAffiliationUrl}
                        onChange={(e) => updateField("currentAffiliationUrl", e.target.value)}
                        placeholder="https://www.university.edu"
                        style={inputStyle}
                        data-testid="input-current-affiliation-url"
                        onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                        onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="public-contact-email" style={labelStyle}>Public Contact Email</label>
                    <input
                      id="public-contact-email"
                      type="email"
                      value={profileForm.email}
                      onChange={(e) => updateField("email", e.target.value)}
                      placeholder="name@university.edu"
                      style={inputStyle}
                      data-testid="input-public-email"
                      onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                      onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                    />
                    <p style={{ fontSize: 12.5, color: "#75777E", marginTop: 5 }}>Shown publicly as the contact link on your portfolio.</p>
                  </div>
                  <div>
                    <label htmlFor="biography" style={labelStyle}>Biography</label>
                    <textarea
                      id="biography"
                      value={profileForm.bio}
                      onChange={(e) => updateField("bio", e.target.value)}
                      placeholder="Tell visitors about your research interests, background, and achievements..."
                      style={{ ...inputStyle, minHeight: 140, resize: "vertical" } as React.CSSProperties}
                      data-testid="input-bio"
                      onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                      onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                    />
                  </div>
                </div>
              </div>

              {/* Social Links */}
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}><Globe size={17} style={{ color: "#B87A0A" }} /> Social &amp; Academic Links</div>
                  <div style={cardDescStyle}>Add links to your other profiles and websites</div>
                </div>
                <div style={{ ...cardBodyStyle }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }} className="social-links-grid">
                    <style>{`@media (max-width: 560px) { .social-links-grid { grid-template-columns: 1fr !important; } }`}</style>
                    {[
                      { id: "website-url", field: "websiteUrl" as const, label: "Personal Website", placeholder: "https://yourwebsite.com", testId: "input-website" },
                      { id: "twitter-url", field: "twitterUrl" as const, label: "Twitter / X", placeholder: "https://twitter.com/yourusername", testId: "input-twitter" },
                      { id: "linkedin-url", field: "linkedinUrl" as const, label: "LinkedIn", placeholder: "https://linkedin.com/in/yourusername", testId: "input-linkedin" },
                      { id: "google-scholar-url", field: "googleScholarUrl" as const, label: "Google Scholar", placeholder: "https://scholar.google.com/citations?user=...", testId: "input-google-scholar" },
                      { id: "orcid-url", field: "orcidUrl" as const, label: "ORCID", placeholder: "https://orcid.org/0000-0000-0000-0000", testId: "input-orcid" },
                      { id: "researchgate-url", field: "researchGateUrl" as const, label: "ResearchGate", placeholder: "https://www.researchgate.net/profile/Your-Name", testId: "input-researchgate" },
                    ].map(({ id, field, label, placeholder, testId }) => (
                      <div key={id}>
                        <label htmlFor={id} style={labelStyle}>{label}</label>
                        <input
                          id={id}
                          value={profileForm[field]}
                          onChange={(e) => updateField(field, e.target.value)}
                          placeholder={placeholder}
                          type="url"
                          style={inputStyle}
                          data-testid={testId}
                          onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                          onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Save button */}
              <div>
                <button
                  onClick={handleSaveProfile}
                  disabled={isSaving}
                  style={btnPrimary(isSaving)}
                  data-testid="button-save-profile"
                >
                  <Save size={14} />
                  {isSaving ? "Saving…" : "Save All Changes"}
                </button>
              </div>
            </div>
          )}

          {/* ═══════ Publications Tab ═══════ */}
          {activeTab === "publications" && (
            <div style={{ marginTop: 20 }}>
              <ManualPublicationsCard
                hasOpenalex={!!tenantData?.tenant?.profile?.openalexId}
                styles={{ cardStyle, cardHeaderStyle, cardTitleStyle, cardDescStyle, cardBodyStyle, inputStyle, labelStyle }}
              />
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}><Star size={17} style={{ color: "#B87A0A" }} /> Featured Publications</div>
                  <div style={cardDescStyle}>Mark publications as featured to highlight them on your portfolio. Featured publications appear prominently at the top.</div>
                </div>
                <div style={cardBodyStyle}>
                  {!tenantData?.tenant?.profile?.openalexId ? (
                    <div style={{ textAlign: "center", padding: "40px 0", color: "#75777E" }}>
                      <BookOpen size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
                      <p style={{ fontSize: 14 }}>Connect your OpenAlex ID to manage publications</p>
                    </div>
                  ) : !publicationsData?.publications?.length ? (
                    <div style={{ textAlign: "center", padding: "40px 0", color: "#75777E" }}>
                      <BookOpen size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
                      <p style={{ fontSize: 14, marginBottom: 14 }}>No publications found. Try syncing your profile.</p>
                      <button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending} style={btnGhost(syncMutation.isPending)}>
                        <RefreshCw size={13} style={{ animation: syncMutation.isPending ? "spin 1s linear infinite" : "none" }} />
                        Sync Now
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "#75777E", paddingBottom: 12, borderBottom: "1px solid rgba(11,31,58,.07)", marginBottom: 12 }}>
                        <span>
                          {publicationsData.publications.filter(p => p.isFeatured).length} featured
                          {publicationsData.publications.filter(p => p.isFeatured).length === 0 && " (showing your top 3 most-cited on your public page — star any 3 below to choose your own)"}
                        </span>
                        <span>{publicationsData.publications.length} total</span>
                      </div>
                      <div style={{ maxHeight: 520, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
                        {publicationsData.publications.map((pub) => (
                          <div
                            key={pub.id}
                            style={{
                              display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 14px", borderRadius: 10,
                              border: pub.isFeatured ? "1px solid rgba(255,199,46,.4)" : "1px solid rgba(11,31,58,.08)",
                              background: pub.isFeatured ? "rgba(255,199,46,.05)" : "#F8F9FA",
                            }}
                          >
                            <button
                              onClick={() => toggleFeaturedMutation.mutate({ publicationId: pub.id, isFeatured: !pub.isFeatured })}
                              disabled={toggleFeaturedMutation.isPending}
                              style={{ background: "none", border: "none", cursor: "pointer", padding: "2px 0", color: pub.isFeatured ? "#FFC72E" : "rgba(11,31,58,.2)", transition: "color .15s", flexShrink: 0, marginTop: 2 }}
                              aria-pressed={pub.isFeatured}
                              aria-label={pub.isFeatured ? `Unfeature "${pub.title}"` : `Feature "${pub.title}"`}
                            >
                              <Star size={18} style={{ fill: pub.isFeatured ? "#FFC72E" : "none" }} />
                            </button>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <h4 style={{ fontSize: 13.5, fontWeight: 600, color: "#0B1F3A", margin: "0 0 3px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                                {pub.title}
                              </h4>
                              <p style={{ fontSize: 12.5, color: "#75777E", margin: "0 0 8px" }}>
                                {pub.journal && <span>{pub.journal}</span>}
                                {pub.publicationYear && <span> &middot; {pub.publicationYear}</span>}
                                {pub.citationCount > 0 && <span> &middot; {pub.citationCount} citations</span>}
                              </p>
                              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                                {pub.isOpenAccess && (
                                  <span style={{ ...chip("green"), fontSize: 11 }}>Open Access</span>
                                )}
                                {pub.doi && (
                                  <a href={`https://doi.org/${pub.doi}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: "#2563EB", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 3 }}>
                                    <ExternalLink size={11} /> DOI
                                  </a>
                                )}
                                {/* FUNC-1: Fixed PDF upload/delete endpoints */}
                                {pub.pdfUrl ? (
                                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                                    <a href={pub.pdfUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: "#059669", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 3 }}>
                                      <FileText size={11} /> PDF
                                    </a>
                                    <button
                                      onClick={() => deletePubPdfMutation.mutate(pub.id)}
                                      disabled={deletePubPdfMutation.isPending}
                                      style={{ background: "none", border: "none", cursor: "pointer", color: "#EF4444", display: "flex", padding: "0 2px" }}
                                      aria-label={`Remove PDF for "${pub.title}"`}
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  </div>
                                ) : (
                                  <label style={{ fontSize: 12, color: "#75777E", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 3 }}
                                    onMouseEnter={e => (e.currentTarget.style.color = "#2563EB")}
                                    onMouseLeave={e => (e.currentTarget.style.color = "#75777E")}
                                  >
                                    <Upload size={11} /> Upload PDF
                                    <input
                                      type="file" accept=".pdf"
                                      style={{ display: "none" }}
                                      aria-label={`Upload PDF for "${pub.title}"`}
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        // FUNC-2: Aligned to 10MB server limit
                                        if (file.size > 10 * 1024 * 1024) {
                                          toast({ title: "File too large", description: "PDF must be under 10MB", variant: "destructive" });
                                          return;
                                        }
                                        uploadPubPdfMutation.mutate({ publicationId: pub.id, file });
                                        e.target.value = "";
                                      }}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Report publication issue */}
              {tenantData?.tenant?.profile?.openalexId && (
                <div className="flex items-center justify-end" style={{ marginTop: 8 }}>
                  <a
                    href={`https://scholar.name/contact?topic=support&subject=publication-issue&openalexId=${tenantData.tenant.profile.openalexId}`}
                    className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors"
                  >
                    Report a publication data issue →
                  </a>
                </div>
              )}
            </div>
          )}

          {/* ═══════ Sections Tab ═══════ */}
          {activeTab === "sections" && (
            <div style={{ marginTop: 20 }}>
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}><FileText size={17} style={{ color: "#B87A0A" }} /> Content Sections</div>
                  <div style={cardDescStyle}>Add custom sections to your portfolio such as Research Interests, Awards, Teaching, or any other content.</div>
                </div>
                <div style={cardBodyStyle}>
                  {/* Add / Edit Form */}
                  <div style={{ paddingBottom: 20, borderBottom: "1px solid rgba(11,31,58,.07)", marginBottom: 20 }}>
                    <p style={{ fontSize: 13.5, fontWeight: 600, color: "#0B1F3A", margin: "0 0 14px" }}>
                      {editingSectionId ? "Edit Section" : "Add New Section"}
                    </p>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }} className="section-form-grid">
                      <style>{`@media (max-width: 560px) { .section-form-grid { grid-template-columns: 1fr !important; } }`}</style>
                      <div>
                        <label htmlFor="section-title" style={labelStyle}>Section Title</label>
                        <input
                          id="section-title"
                          value={sectionTitle}
                          onChange={(e) => setSectionTitle(e.target.value)}
                          placeholder="e.g., Research Interests, Awards, Teaching"
                          style={inputStyle}
                          onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                          onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                        />
                      </div>
                      <div>
                        <label htmlFor="section-type" style={labelStyle}>Section Type</label>
                        <select
                          id="section-type"
                          value={sectionType}
                          onChange={(e) => setSectionType(e.target.value)}
                          style={{ ...inputStyle, cursor: "pointer" }}
                          onFocus={e => ((e.target as HTMLSelectElement).style.borderColor = "#FFC72E")}
                          onBlur={e => ((e.target as HTMLSelectElement).style.borderColor = "rgba(11,31,58,.14)")}
                        >
                          <option value="custom">Custom</option>
                          <option value="research_interests">Research Interests</option>
                          <option value="awards">Awards &amp; Honors</option>
                          <option value="teaching">Teaching</option>
                          <option value="grants">Grants &amp; Funding</option>
                        </select>
                      </div>
                    </div>
                    <div style={{ marginBottom: 14 }}>
                      <label style={labelStyle}>Content</label>
                      <SectionEditor
                        ref={sectionEditorRef}
                        initialContent={{ type: "doc", content: [] }}
                      />
                    </div>
                    {!editingSectionId && (
                      <p style={{ fontSize: 12.5, color: "#75777E", margin: "0 0 10px" }}>
                        New sections start hidden — use the eye icon below to make one visible once you're happy with it.
                      </p>
                    )}
                    <div style={{ display: "flex", gap: 8 }}>
                      {editingSectionId ? (
                        <>
                          <button
                            onClick={() => updateSectionMutation.mutate({ id: editingSectionId, title: sectionTitle, content: JSON.stringify(sectionEditorRef.current?.getJSON()), sectionType })}
                            disabled={!sectionTitle || updateSectionMutation.isPending}
                            style={btnPrimary(!sectionTitle || updateSectionMutation.isPending)}
                          >
                            <Save size={13} />
                            Save Changes
                          </button>
                          <button
                            onClick={() => { setEditingSectionId(null); setSectionTitle(""); setSectionType("custom"); sectionEditorRef.current?.setContent({ type: "doc", content: [] }); }}
                            style={btnGhost()}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => createSectionMutation.mutate({ title: sectionTitle, content: JSON.stringify(sectionEditorRef.current?.getJSON()), sectionType })}
                          disabled={!sectionTitle || createSectionMutation.isPending}
                          style={btnPrimary(!sectionTitle || createSectionMutation.isPending)}
                        >
                          <Plus size={13} />
                          Add Section
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Existing Sections */}
                  <div>
                    <p style={{ fontSize: 13.5, fontWeight: 600, color: "#0B1F3A", margin: "0 0 12px" }}>Your Sections</p>
                    {!sectionsData?.sections?.length ? (
                      <div style={{ textAlign: "center", padding: "36px 0", color: "#75777E" }}>
                        <FileText size={36} style={{ opacity: 0.3, marginBottom: 10 }} />
                        <p style={{ fontSize: 14 }}>No custom sections yet. Add one above!</p>
                      </div>
                    ) : (
                      <DndContext sensors={sectionDragSensors} collisionDetection={closestCenter} measuring={sectionDragMeasuring} onDragEnd={handleSectionDragEnd}>
                        <SortableContext items={sectionsData.sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {sectionsData.sections.map((section) => (
                              <SortableSectionRow
                                key={section.id}
                                section={section}
                                chip={chip}
                                btnIcon={btnIcon}
                                onEdit={() => { setEditingSectionId(section.id); setSectionTitle(section.title); setSectionType(section.sectionType); }}
                                onToggleVisibility={() => updateSectionMutation.mutate({ id: section.id, isVisible: !section.isVisible })}
                                onDelete={() => { if (confirm("Are you sure you want to delete this section?")) deleteSectionMutation.mutate(section.id); }}
                              />
                            ))}
                          </div>
                        </SortableContext>
                      </DndContext>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ═══════ Sync Tab ═══════ */}
          {activeTab === "sync" && (
            <div style={{ marginTop: 20 }}>
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}><History size={17} style={{ color: "#B87A0A" }} /> OpenAlex Sync Management</div>
                  <div style={cardDescStyle}>Profiles check OpenAlex automatically every 30 days. You can also review history or sync manually.</div>
                </div>
                <div style={{ ...cardBodyStyle, display: "flex", flexDirection: "column", gap: 20 }}>
                  {/* FUNC-3: Fixed — uses syncMutation instead of duplicate raw fetch */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px", background: "#F8F9FA", borderRadius: 10, border: "1px solid rgba(11,31,58,.08)" }}>
                    <div>
                      <p style={{ fontSize: 14, fontWeight: 600, color: "#0B1F3A", margin: "0 0 3px" }}>Sync Publications</p>
                      <p style={{ fontSize: 13, color: "#75777E", margin: 0 }}>Check OpenAlex now for newly indexed publications and citation updates</p>
                    </div>
                    <button onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending} style={btnPrimary(syncMutation.isPending)}>
                      <RefreshCw size={13} style={{ animation: syncMutation.isPending ? "spin 1s linear infinite" : "none" }} />
                      {syncMutation.isPending ? "Syncing…" : "Sync Now"}
                    </button>
                  </div>

                  {/* Sync History */}
                  <div>
                    <p style={{ fontSize: 13.5, fontWeight: 600, color: "#0B1F3A", margin: "0 0 12px" }}>Sync History</p>
                    {!syncLogsData?.logs || syncLogsData.logs.length === 0 ? (
                      <div style={{ textAlign: "center", padding: "36px 0", color: "#75777E", borderRadius: 10, border: "1px dashed rgba(11,31,58,.12)", background: "#F8F9FA" }}>
                        <History size={32} style={{ opacity: 0.3, marginBottom: 8 }} />
                        <p style={{ fontSize: 14, margin: "0 0 4px" }}>No sync history yet</p>
                        <p style={{ fontSize: 13, margin: 0 }}>Click &ldquo;Sync Now&rdquo; to fetch your latest publications</p>
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {syncLogsData.logs.map((log) => {
                          const statusColor = log.status === "completed" ? "green" : log.status === "failed" ? "red" : log.status === "in_progress" ? "blue" : undefined;
                          return (
                            <div key={log.id} style={{ padding: "14px 16px", borderRadius: 10, border: "1px solid rgba(11,31,58,.08)", background: "#F8F9FA" }}>
                              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                  {log.status === "completed" && <CheckCircle2 size={17} style={{ color: "#059669", flexShrink: 0 }} />}
                                  {log.status === "failed" && <XCircle size={17} style={{ color: "#EF4444", flexShrink: 0 }} />}
                                  {log.status === "in_progress" && <Clock size={17} style={{ color: "#2563EB", flexShrink: 0, animation: "pulse 2s infinite" }} />}
                                  {log.status === "pending" && <Clock size={17} style={{ color: "#75777E", flexShrink: 0 }} />}
                                  <div>
                                    <p style={{ fontSize: 14, fontWeight: 600, color: "#0B1F3A", margin: "0 0 2px", textTransform: "capitalize" }}>
                                      {log.syncType.replace("_", " ")} Sync
                                    </p>
                                    <p style={{ fontSize: 12.5, color: "#75777E", margin: 0 }}>
                                      Started: {new Date(log.startedAt).toLocaleString()}
                                    </p>
                                  </div>
                                </div>
                                <span style={chip(statusColor)}>{log.status}</span>
                              </div>
                              {log.itemsProcessed !== null && (
                                <p style={{ fontSize: 12.5, color: "#75777E", marginTop: 8 }}>
                                  Processed: {log.itemsProcessed}{log.itemsTotal ? ` / ${log.itemsTotal}` : ""} items
                                </p>
                              )}
                              {log.errorMessage && (
                                <p style={{ fontSize: 12.5, color: "#b91c1c", marginTop: 6 }}>Error: {log.errorMessage}</p>
                              )}
                              {log.completedAt && (
                                <p style={{ fontSize: 12, color: "#75777E", marginTop: 4 }}>
                                  Completed: {new Date(log.completedAt).toLocaleString()}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ═══════ Settings Tab ═══════ */}
          {activeTab === "settings" && (
            <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Traffic */}
              {analyticsSummary && (
                <div style={cardStyle}>
                  <div style={cardHeaderStyle}>
                    <div style={cardTitleStyle}><BarChart3 size={17} style={{ color: "#2563EB" }} /> Traffic</div>
                    <div style={cardDescStyle}>How many people have visited your public profile in the last 30 days.</div>
                  </div>
                  <div style={{ ...cardBodyStyle, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <div style={{ background: "#F8F9FA", borderRadius: 10, padding: "14px 16px", border: "1px solid rgba(11,31,58,.08)" }}>
                      <p style={{ fontSize: 12, color: "#75777E", margin: "0 0 4px" }}>Views</p>
                      <p style={{ fontFamily: "'Newsreader', serif", fontSize: 24, fontWeight: 600, color: "#0B1F3A", margin: 0 }}>{analyticsSummary.totalViews.toLocaleString()}</p>
                    </div>
                    <div style={{ background: "#F8F9FA", borderRadius: 10, padding: "14px 16px", border: "1px solid rgba(11,31,58,.08)" }}>
                      <p style={{ fontSize: 12, color: "#75777E", margin: "0 0 4px" }}>Unique visitors</p>
                      <p style={{ fontFamily: "'Newsreader', serif", fontSize: 24, fontWeight: 600, color: "#0B1F3A", margin: 0 }}>{analyticsSummary.uniqueVisitors.toLocaleString()}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Profile Visibility */}
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}>
                    {isPublic ? <Eye size={17} style={{ color: "#059669" }} /> : <EyeOff size={17} style={{ color: "#75777E" }} />}
                    Profile Visibility
                  </div>
                  <div style={cardDescStyle}>Control who can see your research portfolio</div>
                </div>
                <div style={cardBodyStyle}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", background: "#F8F9FA", borderRadius: 10, border: "1px solid rgba(11,31,58,.08)" }}>
                    <div>
                      <label htmlFor="profile-visibility" style={{ fontSize: 14, fontWeight: 600, color: "#0B1F3A", cursor: "pointer" }}>
                        Public Profile
                      </label>
                      <p style={{ fontSize: 13, color: "#75777E", margin: "3px 0 0" }}>
                        {isPublic ? "Your portfolio is visible to everyone on the internet" : "Your portfolio is hidden from public view"}
                      </p>
                    </div>
                    {/* Custom toggle pill */}
                    <button
                      id="profile-visibility"
                      role="switch"
                      aria-checked={isPublic}
                      onClick={() => handlePrivacyToggle(!isPublic)}
                      disabled={updateProfileMutation.isPending}
                      style={{ width: 44, height: 24, borderRadius: 12, background: isPublic ? "#FFC72E" : "rgba(11,31,58,.2)", border: "none", cursor: updateProfileMutation.isPending ? "not-allowed" : "pointer", position: "relative", transition: "background .2s", flexShrink: 0 }}
                    >
                      <div style={{ position: "absolute", top: 2, left: isPublic ? 22 : 2, width: 20, height: 20, borderRadius: "50%", background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,.2)", transition: "left .2s" }} />
                    </button>
                  </div>
                </div>
              </div>

              {/* CV Upload */}
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}><FileText size={17} style={{ color: "#B87A0A" }} /> CV / Resume</div>
                  <div style={cardDescStyle}>Upload your CV to allow visitors to download it from your portfolio</div>
                </div>
                <div style={cardBodyStyle}>
                  {profile?.cvUrl ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", background: "rgba(5,150,105,.06)", borderRadius: 10, border: "1px solid rgba(5,150,105,.2)" }}>
                      <FileText size={28} style={{ color: "#059669", flexShrink: 0 }} />
                      <div style={{ flex: 1 }}>
                        <p style={{ fontSize: 14, fontWeight: 600, color: "#065f46", margin: "0 0 2px" }}>CV Uploaded</p>
                        <p style={{ fontSize: 13, color: "#059669", margin: 0 }}>Your CV is available for download on your portfolio</p>
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <a href={profile.cvUrl} target="_blank" rel="noopener noreferrer" style={{ ...btnPrimary(), fontSize: 13, padding: "7px 14px", textDecoration: "none" }}>
                          <ExternalLink size={12} /> View
                        </a>
                        <button onClick={() => deleteCvMutation.mutate()} disabled={deleteCvMutation.isPending} style={{ ...btnGhost(deleteCvMutation.isPending), color: "#EF4444", border: "1px solid rgba(239,68,68,.3)" }} aria-label="Remove CV">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ border: "2px dashed rgba(11,31,58,.12)", borderRadius: 10, padding: "32px 24px", textAlign: "center" }}>
                      <FileText size={36} style={{ color: "#75777E", opacity: 0.4, marginBottom: 10 }} />
                      <p style={{ fontSize: 14, color: "#75777E", margin: "0 0 14px" }}>No CV uploaded yet</p>
                      <input ref={cvInputRef} type="file" accept=".pdf,.doc,.docx" onChange={handleCvUpload} style={{ display: "none" }} aria-label="Upload CV file" />
                      <button onClick={() => cvInputRef.current?.click()} disabled={uploadCvMutation.isPending} style={btnGhost(uploadCvMutation.isPending)}>
                        <Upload size={13} />
                        {uploadCvMutation.isPending ? "Uploading…" : "Upload CV"}
                      </button>
                      <p style={{ fontSize: 12.5, color: "#75777E", marginTop: 8 }}>PDF, DOC, or DOCX. Max 10MB.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Theme Selection */}
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}><Palette size={17} style={{ color: "#B87A0A" }} /> Portfolio Theme</div>
                  <div style={cardDescStyle}>Choose a color theme for your research portfolio</div>
                </div>
                <div style={cardBodyStyle}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10 }} className="theme-grid">
                    <style>{`@media (max-width: 480px) { .theme-grid { grid-template-columns: 1fr 1fr !important; } }`}</style>
                    {themesData?.filter((t) => t.isActive).map((theme) => {
                      const isSelected = selectedThemeId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          onClick={() => handleThemeChange(theme.id)}
                          aria-pressed={isSelected}
                          aria-label={`Select ${theme.name} theme`}
                          style={{ position: "relative", padding: "14px 12px", borderRadius: 11, border: isSelected ? "2px solid #FFC72E" : "1px solid rgba(11,31,58,.1)", background: isSelected ? "rgba(255,199,46,.06)" : "#F8F9FA", cursor: "pointer", textAlign: "left", transition: "border .15s, background .15s", fontFamily: "inherit" }}
                        >
                          <div style={{ marginBottom: 8 }}>
                            <ThemePreviewSwatch config={theme.config as ThemeConfig} />
                          </div>
                          <p style={{ fontSize: 13, fontWeight: 600, color: "#0B1F3A", margin: 0 }}>{theme.name}</p>
                          {isSelected && <CheckCircle size={15} style={{ position: "absolute", top: 10, right: 10, color: "#B87A0A" }} />}
                        </button>
                      );
                    })}
                  </div>
                  {themesLoading && (
                    <p style={{ fontSize: 13.5, color: "#75777E", textAlign: "center", padding: "16px 0" }}>Loading themes…</p>
                  )}
                  {!themesLoading && themesError && (
                    <div style={{ textAlign: "center", padding: "16px 0" }}>
                      <p style={{ fontSize: 13.5, color: "#75777E", margin: "0 0 8px" }}>Couldn't load themes right now.</p>
                      <button onClick={() => refetchThemes()} style={btnGhost()}>Try again</button>
                    </div>
                  )}
                  {!themesLoading && !themesError && (!themesData || themesData.length === 0) && (
                    <p style={{ fontSize: 13.5, color: "#75777E", textAlign: "center", padding: "16px 0" }}>No themes are available yet — check back soon.</p>
                  )}
                </div>
              </div>

              {/* Account Settings */}
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}><Settings size={17} style={{ color: "#B87A0A" }} /> Account Settings</div>
                  <div style={cardDescStyle}>Manage your account and portfolio settings</div>
                </div>
                <div style={{ ...cardBodyStyle, display: "flex", flexDirection: "column", gap: 0 }}>
                  {/* Preview Portfolio */}
                  <div style={{ paddingBottom: 18 }}>
                    <p style={{ ...labelStyle, marginBottom: 8 }}>Preview Portfolio</p>
                    {profile?.openalexId && primaryDomain ? (
                      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "#F8F9FA", borderRadius: 9, border: "1px solid rgba(11,31,58,.08)" }}>
                        <ExternalLink size={15} style={{ color: "#0B1F3A", flexShrink: 0 }} />
                        <span style={{ fontSize: 13.5, color: "#44474D", flex: 1 }}>See how visitors will view your portfolio</span>
                        <a href={`https://${primaryDomain.hostname}`} target="_blank" rel="noopener noreferrer"
                          style={{ fontSize: 13, color: "#6F5400", background: "#FFC72E", padding: "6px 14px", borderRadius: 7, textDecoration: "none", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 4 }}
                          data-testid="link-preview-portfolio"
                        >
                          Preview <ExternalLink size={11} />
                        </a>
                      </div>
                    ) : (
                      <p style={{ fontSize: 13.5, color: "#75777E" }}>Connect your OpenAlex ID to preview your portfolio</p>
                    )}
                  </div>
                  <hr style={{ border: "none", borderTop: "1px solid rgba(11,31,58,.07)", margin: "0 0 18px" }} />

                  {/* QR Code */}
                  <div style={{ paddingBottom: 18 }}>
                    <p style={{ ...labelStyle, marginBottom: 8 }}>QR Code</p>
                    {profile?.openalexId ? (
                      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "#F8F9FA", borderRadius: 9, border: "1px solid rgba(11,31,58,.08)" }}>
                        <QrCode size={15} style={{ color: "#0B1F3A", flexShrink: 0 }} />
                        <span style={{ fontSize: 13.5, color: "#44474D", flex: 1 }}>Download a QR code linking to your portfolio</span>
                        <a
                          href={`/api/researcher/${profile.openalexId}/qr-code${primaryDomain ? `?url=https://${primaryDomain.hostname}` : ""}`}
                          download={`${profile.displayName || "portfolio"}-qr-code.png`}
                          style={{ fontSize: 13, color: "#6F5400", background: "#FFC72E", padding: "6px 14px", borderRadius: 7, textDecoration: "none", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 4 }}
                          data-testid="link-download-qr"
                        >
                          <Download size={11} /> Download QR
                        </a>
                      </div>
                    ) : (
                      <p style={{ fontSize: 13.5, color: "#75777E" }}>Connect your OpenAlex ID to generate a QR code</p>
                    )}
                  </div>
                  <hr style={{ border: "none", borderTop: "1px solid rgba(11,31,58,.07)", margin: "0 0 18px" }} />

                  {/* Domain */}
                  <div style={{ paddingBottom: 18 }}>
                    <p style={{ ...labelStyle, marginBottom: 8 }}>Your Site Address</p>
                    {primaryDomain ? (
                      <SiteAddressSettings hostname={primaryDomain.hostname} />
                    ) : (
                      <p style={{ fontSize: 13.5, color: "#75777E" }}>Your domain will be assigned by the administrator</p>
                    )}
                  </div>
                  <hr style={{ border: "none", borderTop: "1px solid rgba(11,31,58,.07)", margin: "0 0 18px" }} />

                  {/* Plan */}
                  <div style={{ paddingBottom: 18 }}>
                    <p style={{ ...labelStyle, marginBottom: 8 }}>Plan</p>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "#F8F9FA", borderRadius: 9, border: "1px solid rgba(11,31,58,.08)" }}>
                      <span style={{ ...chip(), textTransform: "capitalize" }}>{tenant?.plan === "free" ? "Free Trial" : tenant?.plan}</span>
                      {tenant?.plan === "free" ? (
                        <button onClick={() => { window.scrollTo(0, 0); navigate(upgradeUrl); }} style={{ fontSize: 13, color: "#2563EB", background: "none", border: "none", cursor: "pointer", padding: 0, textDecoration: "underline" }}>
                          Upgrade to a paid plan →
                        </button>
                      ) : (
                        <a href="https://scholar.name/contact?topic=support" style={{ fontSize: 13, color: "#2563EB", textDecoration: "underline" }}>Contact support to change your plan</a>
                      )}
                    </div>
                  </div>
                  <hr style={{ border: "none", borderTop: "1px solid rgba(11,31,58,.07)", margin: "0 0 18px" }} />

                  {/* Cancel Subscription / End Trial */}
                  <div style={{ paddingBottom: 18 }}>
                    <p style={{ ...labelStyle, marginBottom: 4, color: "#DC2626" }}>{tenant?.plan === "free" ? "End Trial" : "Cancel Subscription"}</p>
                    <p style={{ fontSize: 13, color: "#75777E", marginBottom: 10 }}>
                      {tenant?.plan === "free"
                        ? "Ending your trial early deactivates your portfolio immediately."
                        : "Your profile stays active until the end of the current billing period."}
                    </p>
                    <a
                      href={`mailto:support@scholar.name?subject=${tenant?.plan === "free" ? "End%20trial" : "Cancel%20subscription"}&body=Please%20${tenant?.plan === "free" ? "end%20my%20trial" : "cancel%20my%20subscription"}%20for%20account%20${encodeURIComponent(userData?.user?.email || "")}.`}
                      style={{ fontSize: 13, color: "#DC2626", textDecoration: "underline" }}
                    >
                      {tenant?.plan === "free" ? "Request early cancellation →" : "Request cancellation →"}
                    </a>
                  </div>
                  <hr style={{ border: "none", borderTop: "1px solid rgba(11,31,58,.07)", margin: "0 0 18px" }} />

                  {/* OpenAlex ID */}
                  <div>
                    <p style={{ ...labelStyle, marginBottom: 8 }}>OpenAlex ID</p>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", background: "#F8F9FA", borderRadius: 9, border: "1px solid rgba(11,31,58,.08)" }}>
                      <span style={{ ...chip(), fontFamily: "monospace", fontSize: 11.5 }}>{profile?.openalexId || "Not connected"}</span>
                      <span style={{ fontSize: 13, color: "#75777E" }}>To change your OpenAlex profile, <a href="https://scholar.name/contact?topic=support" style={{ color: "#2563EB", textDecoration: "underline" }}>contact support</a></span>
                    </div>
                    {profile?.openalexId && (
                      <LinkedRecordsEditor primaryId={profile.openalexId} linkedIds={profile.linkedOpenalexIds ?? []} />
                    )}
                  </div>
                </div>
              </div>

              {/* Change Password */}
              <div style={cardStyle}>
                <div style={cardHeaderStyle}>
                  <div style={cardTitleStyle}><Lock size={17} style={{ color: "#B87A0A" }} /> Change Password</div>
                  <div style={cardDescStyle}>Update your account password</div>
                </div>
                <div style={{ ...cardBodyStyle, display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <label htmlFor="current-password" style={labelStyle}>Current Password</label>
                    <div style={{ position: "relative" }}>
                      <input
                        id="current-password"
                        type={showCurrentPassword ? "text" : "password"}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter current password"
                        style={{ ...inputStyle, paddingRight: 40 }}
                        onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                        onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                        style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#75777E" }}
                        aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                      >
                        {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="new-password" style={labelStyle}>New Password</label>
                    <div style={{ position: "relative" }}>
                      <input
                        id="new-password"
                        type={showNewPassword ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password (min. 8 characters)"
                        style={{ ...inputStyle, paddingRight: 40 }}
                        onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                        onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#75777E" }}
                        aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                      >
                        {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="confirm-password" style={labelStyle}>Confirm New Password</label>
                    <input
                      id="confirm-password"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm new password"
                      style={inputStyle}
                      onFocus={e => (e.target.style.borderColor = "#FFC72E")}
                      onBlur={e => (e.target.style.borderColor = "rgba(11,31,58,.14)")}
                    />
                  </div>

                  <div>
                    <button
                      onClick={handlePasswordChange}
                      disabled={!currentPassword || !newPassword || !confirmPassword || changePasswordMutation.isPending}
                      style={btnPrimary(!currentPassword || !newPassword || !confirmPassword || changePasswordMutation.isPending)}
                    >
                      <Lock size={13} />
                      {changePasswordMutation.isPending ? "Updating…" : "Update Password"}
                    </button>
                  </div>
                </div>
              </div>

              <AccountDataCard cardStyle={cardStyle} cardHeaderStyle={cardHeaderStyle} cardTitleStyle={cardTitleStyle} cardDescStyle={cardDescStyle} cardBodyStyle={cardBodyStyle} inputStyle={inputStyle} labelStyle={labelStyle} />
            </div>
          )}
        </div>
          </>
        )}
      </main>

      <GlobalFooter mode="app" />
    </div>
  );
}
