-- Public Reactions map/feed: show every non-hidden consenting submission
-- whether status is Queued, completed, or anything else. Visibility is is_hidden only.

drop policy if exists "Anyone can read public reactions" on public.reactions;
create policy "Anyone can read public reactions"
  on public.reactions for select
  to anon, authenticated
  using (
    consent_public = true
    and coalesce(is_hidden, false) = false
  );

comment on policy "Anyone can read public reactions" on public.reactions is
  'Public map/feed: consenting + not hidden, any status (queued or completed).';
