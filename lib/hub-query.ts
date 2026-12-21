/** PostgREST / Postgres missing-column style errors. */
export function isMissingColumnError(message: string | null | undefined, column: string) {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes(column.toLowerCase()) &&
    (lower.includes("does not exist") ||
      lower.includes("could not find") ||
      lower.includes("schema cache") ||
      lower.includes("unknown column"))
  );
}

export type HubQueryResult<T> = {
  data: T[];
  error: string | null;
  /** True when is_hidden was unavailable and the query ran without it. */
  hideColumnMissing: boolean;
};

type ThenableQuery<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * Prefer a query that uses `is_hidden`. If that column is missing, fall back so
 * public/admin lists keep working until the hide-flag migration is applied.
 */
export async function withOptionalHiddenColumn<T>(options: {
  withHidden: () => ThenableQuery<T>;
  withoutHidden: () => ThenableQuery<T>;
  /** When true, missing is_hidden is a hard error (e.g. Hidden tab). */
  requireHiddenColumn?: boolean;
  requireHiddenHint?: string;
}): Promise<HubQueryResult<T>> {
  const first = await options.withHidden();
  if (!first.error) {
    return { data: first.data ?? [], error: null, hideColumnMissing: false };
  }

  if (!isMissingColumnError(first.error.message, "is_hidden")) {
    return { data: [], error: first.error.message, hideColumnMissing: false };
  }

  if (options.requireHiddenColumn) {
    return {
      data: [],
      error:
        options.requireHiddenHint ??
        "Hidden filter needs the is_hidden column. Run supabase/migrations/20261219_submissions_hide_flag.sql in Supabase.",
      hideColumnMissing: true,
    };
  }

  const second = await options.withoutHidden();
  if (second.error) {
    return { data: [], error: second.error.message, hideColumnMissing: true };
  }
  return { data: second.data ?? [], error: null, hideColumnMissing: true };
}

export function rowIsHidden(row: {
  is_hidden?: boolean | null;
  hidden_at?: string | null;
}): boolean {
  return row.is_hidden === true || Boolean(row.hidden_at);
}

export function rowIsDeleted(row: { deleted_at?: string | null }): boolean {
  return Boolean(row.deleted_at);
}
