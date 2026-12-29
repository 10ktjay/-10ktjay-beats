-- Homepage FAQ: restore the anonymous Reactions-map answer.
-- Updates only the matching FAQ row. Does not change other FAQ answers or styling.

update public.faqs
set
  answer = 'Yes, your exact location stays anonymous. The map does not track or ping your device—you just type in your city and state (for example, Jacksonville, FL), and only that general area appears on /react if you opt in.',
  updated_at = now()
where lower(trim(question)) = lower(trim('Is the Reactions map anonymous?'));
