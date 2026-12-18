import { STUDIO_EMAIL, packageById } from "@/lib/catalog";
import { isEmail, isHttpUrl } from "@/lib/format";
import { insertActivity, insertBooking } from "@/lib/supabase/studio";
import { createClientOrNull } from "@/utils/supabase/server";

const MAX_FILE = 30 * 1024 * 1024;

export async function POST(request: Request) {
  const form = await request.formData();
  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const projectTitle = text(form, "projectTitle");
  const packageId = text(form, "packageId");
  const date = text(form, "date");
  const rush = text(form, "rush") === "true";
  const referenceUrl = text(form, "referenceUrl");
  const notes = text(form, "notes");
  const stemLink = text(form, "stemLink");
  const payment = text(form, "payment");
  const upload = form.get("stems");
  const file = upload instanceof File && upload.size > 0 ? upload : null;
  const pack = packageById(packageId);

  if (name.length < 2) return error("Add the client name.");
  if (!isEmail(email)) return error("Add a valid email.");
  if (projectTitle.length < 2) return error("Add a project title.");
  if (!pack) return error("Pick a package.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return error("Pick a valid date.");
  if (payment !== "deposit" && payment !== "full") return error("Choose a deposit or pay-in-full.");
  if (referenceUrl && !isHttpUrl(referenceUrl)) return error("Reference links need to start with http:// or https://.");
  if (!file && !stemLink) return error("Upload stems or paste a Google Drive, Dropbox, or WeTransfer link.");
  if (stemLink && !isHttpUrl(stemLink)) return error("The stem link needs to start with http:// or https://.");
  if (file && file.size > MAX_FILE) {
    return error("File is over 30 MB. Send a Drive, Dropbox, or WeTransfer link instead.", 413);
  }

  const rushFee = rush ? pack.rush : 0;
  const total = pack.price + rushFee;
  const dueToday = payment === "full" ? total : total / 2;

  let persisted = false;
  const supabase = await createClientOrNull();
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    try {
      await insertBooking(supabase, {
        userId: user?.id ?? null,
        clientName: name,
        email,
        projectTitle,
        packageName: pack.name,
        rush,
        payment: payment as "deposit" | "full",
        notes,
        stemLink,
        referenceUrl,
      });
      persisted = true;
      if (user?.id) {
        await insertActivity(supabase, user.id, {
          kind: "booking",
          title: "Mix booking submitted",
          detail: `${projectTitle} · ${pack.name} · ${payment === "full" ? "Paid in Full" : "50% Deposit"}`,
        }).catch(() => undefined);
      }
    } catch (err) {
      console.info("Booking Supabase insert skipped:", err instanceof Error ? err.message : err);
    }
  }

  console.info(
    `Booking for ${STUDIO_EMAIL}: ${projectTitle} / ${pack.name} / ${email} / file ${file?.name ?? "none"} / supabase=${persisted}`,
  );

  return Response.json({
    ok: true,
    notify: STUDIO_EMAIL,
    total,
    dueToday,
    persisted,
    notesReceived: notes.length > 0,
    message: persisted
      ? `Booking saved for ${projectTitle}. Due today: $${dueToday.toFixed(2)}. Track it in Your studio → Submissions when signed in.`
      : `Booking request received for ${projectTitle}. A confirmation would go to ${email}, and a studio notice to ${STUDIO_EMAIL}, once Resend is connected. Due today: $${dueToday.toFixed(2)}. No charge was placed.`,
  });
}

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function error(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}
