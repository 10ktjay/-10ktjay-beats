"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { isMasterOwner, isOwnerAccount } from "@/lib/auth/permissions";
import { formatAuthError } from "@/lib/auth/errors";
import { useAuth } from "@/components/auth-provider";
import { Banner, Field, ghostButton, inputClass, primaryButton } from "@/components/ui";
import { cx } from "@/lib/format";

export function DeleteAccountZone() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const email = user?.email ?? "";
  const blocked =
    isMasterOwner(email) || isOwnerAccount({ email, role: user?.role });

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function closeModal() {
    if (pending) return;
    setOpen(false);
    setTyped("");
    setError("");
  }

  async function onDelete(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (typed.trim() !== "DELETE") {
      setError('Type DELETE in all caps to enable permanent deletion.');
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmation: "DELETE",
          email,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
      } | null;

      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || "Could not delete account.");
      }

      await signOut().catch(() => undefined);
      setOpen(false);
      router.replace("/?deleted=1");
      router.refresh();
    } catch (err) {
      console.error("[delete-account]", err);
      setError(formatAuthError(err, "Could not delete account."));
    } finally {
      setPending(false);
    }
  }

  const canConfirm = typed.trim() === "DELETE" && !pending;

  return (
    <section className="mt-5 rounded-2xl border border-[#C81D48]/35 bg-[#0f0f13]/90 p-5 shadow-[0_0_28px_rgba(158,16,50,0.12)] backdrop-blur-xl">
      <p className="text-xs font-semibold tracking-[0.16em] text-[#C81D48] uppercase">Danger zone</p>
      <h2 className="mt-2 font-display text-xl font-semibold text-foreground">Delete account</h2>
      <p className="mt-2 max-w-xl text-sm leading-6 text-secondary">
        Permanently delete your 10K UNDERGROUNDMIX account, profile, and membership. Active Insider/VIP
        billing is canceled. Completed orders may be kept in anonymized form for accounting. This cannot be
        undone.
      </p>

      {blocked ? (
        <div className="mt-4">
          <Banner tone="error">
            The studio owner account cannot be deleted from Settings. Contact support if you need help
            transferring ownership.
          </Banner>
        </div>
      ) : (
        <button
          type="button"
          className={cx(
            primaryButton,
            "mt-4 border border-[#C81D48]/50 bg-gradient-to-r from-[#4A0516] to-[#C81D48]",
          )}
          onClick={() => {
            setError("");
            setTyped("");
            setOpen(true);
          }}
        >
          Delete account
        </button>
      )}

      {open ? (
        <div className="fixed inset-0 z-[90] flex items-end justify-center p-4 sm:items-center">
          <div
            className="absolute inset-0 bg-black/75 backdrop-blur-md"
            aria-hidden="true"
            onClick={closeModal}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative z-10 w-full max-w-md overflow-y-auto rounded-2xl border border-[#C81D48]/40 bg-[#0f0f13]/98 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.7)] backdrop-blur-xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id={titleId} className="font-display text-2xl font-semibold text-white">
              Permanently delete account?
            </h3>
            <p className="mt-3 text-sm leading-6 text-[#D1D5DB]">
              This removes sign-in access for <span className="font-semibold text-white">{email}</span>,
              cancels membership billing, and anonymizes your profile. It cannot be undone.
            </p>

            <form onSubmit={onDelete} className="mt-5 space-y-3">
              <Field
                label='Type DELETE to confirm'
                htmlFor="delete-confirm"
                hint="Must match exactly — all caps."
              >
                <input
                  id="delete-confirm"
                  value={typed}
                  onChange={(event) => setTyped(event.target.value)}
                  className={inputClass}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="DELETE"
                  disabled={pending}
                />
              </Field>

              {error ? <Banner tone="error">{error}</Banner> : null}

              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" className={ghostButton} onClick={closeModal} disabled={pending}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className={cx(
                    primaryButton,
                    "flex-1 border border-[#C81D48]/50 bg-gradient-to-r from-[#4A0516] to-[#C81D48]",
                  )}
                  disabled={!canConfirm}
                >
                  {pending ? "Deleting…" : "Permanently delete my account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}
