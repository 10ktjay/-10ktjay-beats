import type { CalendarEvent } from "@/lib/studio/calendar";

export type PaymentStatus = "pending" | "deposit_paid" | "paid_in_full" | "cancelled";
export type LineItem = { label: string; amountCents: number };

export type StudioOrderRow = {
  order_id: string;
  user_id: string | null;
  client_name: string;
  client_email: string;
  project_title: string;
  package_id: string;
  package_name: string;
  category: string;
  payment_option: "deposit" | "full";
  payment_status: PaymentStatus;
  line_items: LineItem[];
  subtotal_cents: number;
  discount_cents: number;
  promo_code: string | null;
  total_cents: number;
  deposit_cents: number;
  amount_paid_cents: number;
  paid_at: string | null;
  paid_in_full_at: string | null;
  checkout_session_id: string | null;
  balance_session_id: string | null;
  receipt_url: string | null;
  balance_receipt_url: string | null;
  turnaround_label: string | null;
  revisions_label: string | null;
  revisions_included: number;
  revision_rounds: number;
  extra_revision_cents: number;
  invoice_notes: string[];
  desired_date: string | null;
  session_start: string | null;
  session_end: string | null;
  timezone: string;
  schedule_conflict: boolean;
  calendar_sequence: number;
  meeting_needed: boolean;
  meeting_platform: string | null;
  meeting_url: string | null;
  meeting_note: string | null;
  preview_file_key: string | null;
  preview_file_name: string | null;
  preview_content_type: string | null;
  final_file_key: string | null;
  final_file_name: string | null;
  final_email_sent_at: string | null;
  balance_link_sent_at: string | null;
  balance_reminder_sent_at: string | null;
  confirmation_sent_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  token_nonce: string;
  created_at: string;
  updated_at: string;
};

export type RevisionNote = {
  id: string;
  authorRole: "client" | "admin";
  authorName: string;
  timestampSeconds: number;
  text: string;
  resolved: boolean;
  submitted: boolean;
  round: number | null;
  createdAt: string;
};

export type AgreementReceipt = { version: string; title: string; name: string; email: string; acceptedAt: string; hash: string };

export type OrderGroup = "action" | "active" | "completed" | "pending" | "cancelled";

/** Client-safe view. Never carries R2 keys. */
export type OrderView = {
  id: string;
  projectTitle: string;
  packageName: string;
  category: string;
  clientName: string;
  clientEmail: string;
  status: string;
  group: OrderGroup;
  paymentOption: "deposit" | "full";
  paymentStatus: PaymentStatus;
  lineItems: LineItem[];
  subtotalCents: number;
  discountCents: number;
  promoCode: string | null;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
  receiptUrl: string | null;
  balanceReceiptUrl: string | null;
  turnaround: string | null;
  revisionsLabel: string | null;
  revisionsIncluded: number;
  revisionRounds: number;
  extraRevisionCents: number;
  desiredDate: string | null;
  sessionStart: string | null;
  sessionEnd: string | null;
  timezone: string;
  scheduleConflict: boolean;
  meetingNeeded: boolean;
  meetingPlatform: string | null;
  meetingUrl: string | null;
  meetingNote: string | null;
  calendar: { event: CalendarEvent; icsUrl: string } | null;
  preview: { kind: "audio" | "video" } | null;
  finalReady: boolean;
  final: { name: string; url: string } | null;
  retentionUntil: string | null;
  notes: RevisionNote[];
  agreement: AgreementReceipt | null;
  cancelReason: string | null;
  createdAt: string;
};

export type AdminOrderView = OrderView & {
  userId: string | null;
  previewName: string | null;
  finalName: string | null;
  adminPreviewUrl: string | null;
  adminFinalUrl: string | null;
  finalEmailSentAt: string | null;
  balanceLinkSentAt: string | null;
  balanceReminderSentAt: string | null;
  clientUrl: string;
};

export type ClientPrefs = {
  contactName: string;
  phone: string;
  preferredPlatform: string;
  emailReminders: boolean;
  emailRevisionReplies: boolean;
};

export type HubData = {
  orders: OrderView[];
  viewer: { signedIn: boolean; verified: boolean; email: string };
  prefs: ClientPrefs | null;
  perks: { newsletter: "subscribed" | "unsubscribed" | "none"; aiMaster: "available" | "used" | "none" } | null;
  policy: { deposit: string; balance: string; retention: string };
};

export type AdminService = {
  id: string;
  kind: "package" | "podcast";
  group: string;
  title: string;
  description: string;
  price: number;
  salePrice: number | null;
  saveBadge: number | null;
  popular: boolean;
  promoBadge: string;
  days: number;
  daysMax: number | null;
  turnaroundLabel: string;
  turnaroundDefault: string;
  revisionsLabel: string;
  revisionsDefault: string;
  rush: number;
  visible: boolean;
};

export type AdminClient = {
  key: string;
  name: string;
  email: string;
  hasAccount: boolean;
  phone: string;
  platform: string;
  orders: number;
  paidCents: number;
  balanceCents: number;
  lastOrderAt: string | null;
  joinedAt: string | null;
  bookings: Array<{ id: string; title: string; status: PaymentStatus }>;
};
