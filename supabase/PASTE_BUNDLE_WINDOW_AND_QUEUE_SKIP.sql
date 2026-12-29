-- Same-project mix bundles: 30-day redemption window.
-- Queue Skip stays $30.00 and no longer carries a nested rush fee.
-- Does not change Full Album $2,000 or album rush $350.

update public.service_packages
set
  summary = replace(summary, 'redeem within 90 days', 'redeem within 30 days'),
  includes = replace(includes::text, 'redeem within 90 days', 'redeem within 30 days')::jsonb
where id in (
  'stereo-3', 'stereo-5',
  'vocal-3', 'vocal-5',
  'full-mix-3', 'full-mix-5',
  'stem-3', 'stem-5'
);

update public.service_packages
set
  rush = 0,
  summary = 'Priority intake. Moves files to the front of the intake queue when a slot opens. Does not shorten the turnaround clock on its own.',
  includes = '["Priority intake","Moves files to the front of the intake queue when a slot opens","Does not shorten the turnaround clock on its own"]'::jsonb
where id = 'queue-skip'
  and price = 30;
