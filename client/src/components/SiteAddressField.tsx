import { useEffect, useId, useState } from "react";
import { CheckCircle, Loader2, XCircle } from "lucide-react";
import { validateSubdomain } from "@shared/subdomain";

export type SiteAddressStatus = "idle" | "checking" | "available" | "unavailable" | "error";

interface SiteAddressFieldProps {
  value: string;
  onChange: (value: string) => void;
  onStatusChange?: (status: SiteAddressStatus) => void;
  // The address the account already has; it counts as available to itself.
  currentSubdomain?: string | null;
  label?: string;
  inputClassName?: string;
  serverError?: string | null;
}

const BASE_INPUT = "w-full px-3 py-2.5 text-[14.5px] text-[#171C1F] bg-white border border-midnight/[.14] rounded-lg outline-none box-border";

export default function SiteAddressField({
  value,
  onChange,
  onStatusChange,
  currentSubdomain,
  label = "Your site address",
  inputClassName = BASE_INPUT,
  serverError,
}: SiteAddressFieldProps) {
  const inputId = useId();
  const messageId = useId();
  const [status, setStatus] = useState<SiteAddressStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    onStatusChange?.(status);
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!value) {
      setStatus("idle");
      setMessage(null);
      return;
    }
    if (currentSubdomain && value === currentSubdomain) {
      setStatus("available");
      setMessage("This is your current address.");
      return;
    }
    const localError = validateSubdomain(value);
    if (localError) {
      setStatus("unavailable");
      setMessage(localError);
      return;
    }
    setStatus("checking");
    setMessage(null);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/auth/subdomain-available?name=${encodeURIComponent(value)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("check failed");
        const data = await response.json() as { available: boolean; message: string | null };
        setStatus(data.available ? "available" : "unavailable");
        setMessage(data.available ? `${value}.scholar.name is available.` : (data.message || "That address is taken."));
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        // Don't block the form when the check itself fails; the server
        // re-checks on submit.
        setStatus("error");
        setMessage(null);
      }
    }, 350);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [value, currentSubdomain]);

  const shownMessage = serverError || message;
  const isBad = !!serverError || status === "unavailable";

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-[13px] text-midnight font-medium">{label}</label>
      <div className="flex items-stretch">
        <input
          id={inputId}
          value={value}
          onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
          placeholder="jane-smith"
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          aria-describedby={shownMessage ? messageId : undefined}
          aria-invalid={isBad}
          className={`${inputClassName} rounded-r-none min-w-0`}
          data-testid="input-site-address"
        />
        <span className="inline-flex items-center px-3 text-[13.5px] text-[#44474D] bg-[#F0F4F8] border border-l-0 border-midnight/[.14] rounded-r-lg whitespace-nowrap">
          .scholar.name
        </span>
      </div>
      {status === "checking" && (
        <p className="text-[12px] text-[#75777E] flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> Checking…</p>
      )}
      {shownMessage && status !== "checking" && (
        <p id={messageId} className={`text-[12px] flex items-center gap-1.5 ${isBad ? "text-[#B33A3A]" : "text-[#2F6D3A]"}`} role={isBad ? "alert" : undefined}>
          {isBad ? <XCircle size={12} /> : <CheckCircle size={12} />} {shownMessage}
        </p>
      )}
    </div>
  );
}
