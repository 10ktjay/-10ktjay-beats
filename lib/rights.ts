import { licenseById } from "@/lib/catalog";
import { PRODUCER_CREDIT, PRODUCER_NAME } from "@/lib/brand";
import type { LicenseId } from "@/lib/types";
import type { OrderRecord } from "@/lib/account-data";

export { PRODUCER_CREDIT, PRODUCER_NAME };

export type SplitContributor = {
  name: string;
  role: string;
  percent: number;
  side: "master" | "composition";
};

export type SplitSheet = {
  orderId: string;
  orderDate: string;
  title: string;
  licenseName: string;
  licenseId: LicenseId;
  advance: string;
  masterRoyalty: string;
  publishingSplit: string;
  credit: string;
  publishedAt?: string;
  uploadedAt: string;
  usage: Array<{ label: string; value: string }>;
  master: SplitContributor[];
  composition: SplitContributor[];
  exclusiveNote?: string;
};

export const BEFORE_RELEASE_CHECKLIST = [
  "Sign the split sheet / producer agreement before uploading to a distributor.",
  "Register exact splits totaling 100% with your PRO (ASCAP, BMI, or SESAC), The MLC (mechanicals), and SoundExchange (digital radio).",
  `Credit “${PRODUCER_CREDIT}”.`,
] as const;

export const ROYALTIES_GUIDE = [
  {
    id: "master-vs-comp",
    title: "Master royalties vs. composition royalties",
    body: "Master (sound-recording) money comes from DSPs like Apple Music, Spotify, and Tidal for streams of the recording, plus SoundExchange for non-interactive digital radio (Pandora, Sirius XM, and similar). Composition (song) money is the underlying musical work — performance royalties through PROs (ASCAP, BMI, or SESAC) and mechanicals through The MLC in the U.S.",
  },
  {
    id: "writer-publisher",
    title: "Writer’s share vs. publisher’s share",
    body: "On the composition side, PROs usually split a performance royalty into a writer’s share and a publisher’s share. Your split sheet should show who owns which percentage of the song so registrations match what you signed. Default 10K leases start at 50% writer’s share to 10KTJay and 50% to the artist, adjustable when co-producers are involved.",
  },
  {
    id: "lock-before-release",
    title: "Lock paperwork before you release",
    body: "Written producer agreements and split sheets should be signed before you upload to DistroKid, TuneCore, UnitedMasters, or any other distributor. Fixing wrong splits after a song is live is slower, messier, and can stall payments.",
  },
  {
    id: "disclaimer",
    title: "Educational tools — not legal advice",
    body: "These summaries and templates help you organize conversations with your collaborators and admins. They are not a substitute for a lawyer, Copyright Office registration, or your PRO/MLC/SoundExchange account setup.",
  },
] as const;

export function formatPublishDate(isoDate: string) {
  const date = new Date(`${isoDate.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function buildSplitSheet(input: {
  order: OrderRecord;
  artistName?: string;
  licenseId?: LicenseId;
  title?: string;
  publishedAt?: string;
}): SplitSheet {
  const line = input.order.lines?.[0];
  const licenseId =
    input.licenseId ??
    line?.licenseId ??
    inferLicenseId(input.order.items[0] ?? "") ??
    "premium";
  const license = licenseById(licenseId);
  const title =
    input.title ??
    line?.title ??
    (input.order.items[0]?.split(" · ")[0] ?? "Licensed beat");
  const artist = (input.artistName?.trim() || "Artist / Licensee").slice(0, 80);
  const publishedAt = input.publishedAt ?? line?.publishedAt;

  const master: SplitContributor[] =
    licenseId === "exclusive"
      ? [
          { name: artist, role: "Recording owner (new song)", percent: 100, side: "master" },
        ]
      : [
          {
            name: artist,
            role: "Recording owner (new song)",
            percent: 100,
            side: "master",
          },
        ];

  const composition: SplitContributor[] = [
    { name: PRODUCER_NAME, role: "Producer / Writer", percent: 50, side: "composition" },
    { name: artist, role: "Artist / Writer", percent: 50, side: "composition" },
  ];

  return {
    orderId: input.order.id,
    orderDate: input.order.date,
    title,
    licenseName: license.name,
    licenseId,
    advance: license.terms.advance,
    masterRoyalty: license.terms.masterRoyalty,
    publishingSplit: license.terms.publishingSplit,
    credit: license.terms.credit,
    publishedAt,
    uploadedAt: input.order.date,
    usage: license.specs,
    master,
    composition,
    exclusiveNote:
      licenseId === "exclusive"
        ? "Exclusive is an exclusive instrumental license by default — not an automatic copyright buyout. Request a custom producer agreement, SoundExchange LOD, or prior-lease clearance when a label needs paper."
        : undefined,
  };
}

export function splitSheetPlainText(sheet: SplitSheet) {
  const lines = [
    "10K UNDERGROUNDMIX — Split Sheet & License Summary",
    `Order: ${sheet.orderId}`,
    `Order / upload date: ${sheet.orderDate}`,
    sheet.publishedAt ? `Beat first published: ${formatPublishDate(sheet.publishedAt)}` : null,
    `Title: ${sheet.title}`,
    `License: ${sheet.licenseName}`,
    `Advance / lease fee: ${sheet.advance}`,
    `Master royalty / points: ${sheet.masterRoyalty}`,
    `Publishing split: ${sheet.publishingSplit}`,
    `Required credit: ${sheet.credit}`,
    "",
    "Master (sound recording) — 100%",
    ...sheet.master.map((row) => `  ${row.name} · ${row.role} · ${row.percent}%`),
    "",
    "Composition (song) — 100%",
    ...sheet.composition.map((row) => `  ${row.name} · ${row.role} · ${row.percent}%`),
    "",
    "Usage caps",
    ...sheet.usage.map((spec) => `  ${spec.label}: ${spec.value}`),
    "",
    "Before you release",
    ...BEFORE_RELEASE_CHECKLIST.map((item, index) => `  ${index + 1}. ${item}`),
    "",
    "Publication trail note: store upload / order timestamps are a trail only — not a substitute for U.S. Copyright Office registration.",
    "Educational summary only — not legal advice.",
  ];
  return lines.filter((line) => line !== null).join("\n");
}

function inferLicenseId(label: string): LicenseId | null {
  const lower = label.toLowerCase();
  if (lower.includes("exclusive")) return "exclusive";
  if (lower.includes("premium")) return "premium";
  if (lower.includes("basic")) return "basic";
  return null;
}
