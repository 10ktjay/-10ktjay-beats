/**
 * Site-wide public visibility for storefront media (beats, packs, vault, clips).
 *
 * Public surfaces must exclude:
 *   - is_hidden = true  (or hidden_at IS NOT NULL)
 *   - deleted_at IS NOT NULL  /  status = 'deleted'
 *
 * OCC Hide keeps the row + R2 objects. OCC Delete soft-deletes and revokes R2.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingColumnError } from "@/lib/hub-query";

export type VisibilityRow = {
  is_hidden?: boolean | null;
  hidden_at?: string | null;
  deleted_at?: string | null;
  status?: string | null;
};

/** True when the row must not appear on public surfaces. */
export function isPubliclyUnavailable(row: VisibilityRow | null | undefined): boolean {
  if (!row) return true;
  if (row.is_hidden === true) return true;
  if (row.hidden_at) return true;
  if (row.deleted_at) return true;
  if (typeof row.status === "string" && row.status.toLowerCase() === "deleted") return true;
  return false;
}

export function isPubliclyVisible(row: VisibilityRow | null | undefined): boolean {
  return !isPubliclyUnavailable(row);
}

export function rowIsHidden(row: VisibilityRow | null | undefined): boolean {
  if (!row) return false;
  return row.is_hidden === true || Boolean(row.hidden_at);
}

export function rowIsDeleted(row: VisibilityRow | null | undefined): boolean {
  if (!row) return false;
  if (row.deleted_at) return true;
  return typeof row.status === "string" && row.status.toLowerCase() === "deleted";
}

/** Columns to select when applying visibility (tolerate lag via withOptionalVisibility). */
export const VISIBILITY_SELECT = "is_hidden,hidden_at,deleted_at" as const;

type FilterableQuery = {
  eq: (column: string, value: unknown) => FilterableQuery;
  or: (filters: string) => FilterableQuery;
  is: (column: string, value: null) => FilterableQuery;
  neq: (column: string, value: unknown) => FilterableQuery;
};

/**
 * Apply the strict public visibility predicate to a PostgREST query builder.
 * Call after status/is_published filters.
 *
 * Equivalent SQL:
 *   coalesce(is_hidden, false) = false
 *   AND hidden_at IS NULL
 *   AND deleted_at IS NULL
 *   AND coalesce(status, '') <> 'deleted'
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyPublicVisibilityFilter(query: any): any {
  return (query as FilterableQuery)
    .or("is_hidden.is.null,is_hidden.eq.false")
    .is("hidden_at", null)
    .is("deleted_at", null)
    .or("status.is.null,status.neq.deleted");
}

/**
 * Lighter filter when the table has no `status` column (e.g. video_previews, releases).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyPublicVisibilityFilterNoStatus(query: any): any {
  return (query as FilterableQuery)
    .or("is_hidden.is.null,is_hidden.eq.false")
    .is("hidden_at", null)
    .is("deleted_at", null);
}

type QueryResult<T> = { data: T[] | null; error: { message: string } | null };

export type VisibilityQueryResult<T> = {
  data: T[];
  error: string | null;
  /** True when visibility columns were missing and the fallback query ran. */
  visibilityColumnMissing: boolean;
};

/**
 * Run a public query with visibility filters; if columns are missing (migration lag),
 * fall back to the unfiltered builder so the storefront stays up until PASTE SQL runs.
 */
export async function withOptionalVisibility<T = Record<string, unknown>>(options: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  withVisibility: () => PromiseLike<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  withoutVisibility: () => PromiseLike<any>;
  requireVisibility?: boolean;
  requireHint?: string;
}): Promise<VisibilityQueryResult<T>> {
  const first = (await options.withVisibility()) as QueryResult<T>;
  if (!first.error) {
    return { data: (first.data ?? []) as T[], error: null, visibilityColumnMissing: false };
  }

  const msg = first.error.message;
  const missingVisibility =
    isMissingColumnError(msg, "is_hidden") ||
    isMissingColumnError(msg, "hidden_at") ||
    isMissingColumnError(msg, "deleted_at");

  if (!missingVisibility) {
    return { data: [], error: msg, visibilityColumnMissing: false };
  }

  if (options.requireVisibility) {
    return {
      data: [],
      error:
        options.requireHint ??
        "Visibility columns missing. Run supabase/PASTE_MEDIA_VISIBILITY.sql in Supabase.",
      visibilityColumnMissing: true,
    };
  }

  const second = (await options.withoutVisibility()) as QueryResult<T>;
  if (second.error) {
    return { data: [], error: second.error.message, visibilityColumnMissing: true };
  }
  return { data: (second.data ?? []) as T[], error: null, visibilityColumnMissing: true };
}

/**
 * Client-side filter after a select that included visibility columns
 * (or omitted them when migration lagged — those rows pass through).
 */
export function filterPubliclyVisible<T>(rows: T[]): T[] {
  return rows.filter((row) => isPubliclyVisible(row as VisibilityRow));
}

/** Patch payloads for OCC hide / restore. */
export function hidePatch(now = new Date().toISOString()) {
  return { is_hidden: true, hidden_at: now };
}

export function restorePatch() {
  return { is_hidden: false, hidden_at: null };
}

/** Soft-delete patch for tables with a status column (uploads). */
export function softDeleteUploadPatch(now = new Date().toISOString()) {
  return { deleted_at: now, is_hidden: true, hidden_at: now, status: "deleted" as const };
}

/** Soft-delete patch for tables without status (beats, releases, clips, demos). */
export function softDeleteRowPatch(now = new Date().toISOString()) {
  return { deleted_at: now, is_hidden: true, hidden_at: now };
}

/**
 * Block public media proxy / signed downloads when the object key belongs to a
 * hidden or soft-deleted catalog row. Returns true when the key is allowed.
 */
export async function isMediaKeyPubliclyAllowed(
  admin: SupabaseClient,
  key: string,
): Promise<boolean> {
  const normalized = key.replace(/^\/+/, "");
  if (!normalized) return false;

  // Covers/avatars are brand/account assets — always allow when prefix-ok upstream.
  if (normalized.startsWith("covers/") || normalized.startsWith("avatars/")) {
    return true;
  }

  const uploadByKey = await admin
    .from("uploads")
    .select("id,is_hidden,hidden_at,deleted_at,status,r2_key,preview_url,cover_url,metadata")
    .eq("r2_key", normalized)
    .limit(3);

  if (!uploadByKey.error && uploadByKey.data?.length) {
    return uploadByKey.data.every((row) => isPubliclyVisible(row) && row.status === "published");
  }

  // Scan recent uploads for preview/cover/metadata key matches (bounded).
  const uploadScan = await admin
    .from("uploads")
    .select("id,is_hidden,hidden_at,deleted_at,status,r2_key,preview_url,cover_url,metadata")
    .order("created_at", { ascending: false })
    .limit(250);

  if (!uploadScan.error && uploadScan.data?.length) {
    const match = uploadScan.data.find((row) => rowReferencesKey(row, normalized));
    if (match) {
      return isPubliclyVisible(match) && String(match.status || "") === "published";
    }
  } else if (uploadScan.error && isMissingVisibilityError(uploadScan.error.message)) {
    const fallback = await admin
      .from("uploads")
      .select("id,status,r2_key,preview_url,cover_url,metadata")
      .order("created_at", { ascending: false })
      .limit(250);
    if (!fallback.error && fallback.data?.length) {
      const match = fallback.data.find((row) => rowReferencesKey(row, normalized));
      if (match) return String(match.status || "") === "published";
    }
  }

  const beatScan = await admin
    .from("beats")
    .select("id,is_hidden,hidden_at,deleted_at,is_published,preview_url,cover_url")
    .order("created_at", { ascending: false })
    .limit(200);

  if (!beatScan.error && beatScan.data?.length) {
    const match = beatScan.data.find((row) => rowReferencesKey(row, normalized));
    if (match) {
      if (match.is_published === false) return false;
      return isPubliclyVisible(match);
    }
  }

  const clipByKey = await admin
    .from("video_previews")
    .select("id,is_hidden,hidden_at,deleted_at,is_featured,video_url,thumbnail_url,r2_key")
    .eq("r2_key", normalized)
    .limit(3);

  if (!clipByKey.error && clipByKey.data?.length) {
    return clipByKey.data.every((row) => isPubliclyVisible(row) && row.is_featured !== false);
  }

  const clipScan = await admin
    .from("video_previews")
    .select("id,is_hidden,hidden_at,deleted_at,is_featured,video_url,thumbnail_url,r2_key")
    .order("created_at", { ascending: false })
    .limit(100);

  if (!clipScan.error && clipScan.data?.length) {
    const match = clipScan.data.find((row) => rowReferencesKey(row, normalized));
    if (match) {
      if (match.is_featured === false) return false;
      return isPubliclyVisible(match);
    }
  }

  // Unknown key under an allowlisted public prefix — allow (legacy / orphan objects).
  return true;
}

function isMissingVisibilityError(message: string) {
  return (
    isMissingColumnError(message, "is_hidden") ||
    isMissingColumnError(message, "hidden_at") ||
    isMissingColumnError(message, "deleted_at")
  );
}

function rowReferencesKey(
  row: {
    r2_key?: string | null;
    preview_url?: string | null;
    cover_url?: string | null;
    video_url?: string | null;
    thumbnail_url?: string | null;
    metadata?: unknown;
  },
  key: string,
): boolean {
  const values: Array<string | null | undefined> = [
    row.r2_key,
    row.preview_url,
    row.cover_url,
    row.video_url,
    row.thumbnail_url,
  ];
  if (row.metadata && typeof row.metadata === "object") {
    const meta = row.metadata as Record<string, unknown>;
    for (const value of Object.values(meta)) {
      if (typeof value === "string") values.push(value);
    }
  }
  return values.some((value) => typeof value === "string" && (value === key || value.includes(key)));
}
