"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { SOCIALS, STUDIO_EMAIL } from "@/lib/catalog";
import { isEmail } from "@/lib/format";
import { TipJarButton } from "@/components/tip-jar";
import { Banner, Field, inputClass, primaryButton } from "@/components/ui";

const SUBJECTS = [
  "Beat Licensing",
  "Exclusive Rights",
  "Mixing & Mastering",
  "Video / Short-Form Clips",
  "Listen & React",
  "General",
] as const;

export function ContactSection() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState<(typeof SUBJECTS)[number] | "">("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (name.trim().length < 2) return setError("Add your name.");
    if (!isEmail(email)) return setError("Add a valid email.");
    if (!subject) return setError("Pick a subject.");
    if (message.trim().length < 8) return setError("Add a short message.");

    setPending(true);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          subject,
          message: message.trim(),
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string; message?: string }
        | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not send that message. Try again.");
        return;
      }
      setSuccess(data.message ?? "Message received.");
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch {
      setError("Could not reach the contact desk. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="contact" className="border-t border-line bg-panel scroll-mt-16">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground">Contact 10K Undergroundmix</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-secondary">
            Questions about custom beats, exclusive rights, mixing bookings, or collaborations?
          </p>
          <a href={`mailto:${STUDIO_EMAIL}`} className="mt-4 inline-block text-sm font-semibold text-gold hover:underline">
            {STUDIO_EMAIL}
          </a>
          <div className="mt-4">
            <TipJarButton
              source="contact"
              className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#E11D2E]/45 bg-[#E11D2E]/10 px-4 text-sm font-semibold text-[#E11D2E] transition hover:bg-[#E11D2E]/20"
            />
          </div>
          <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2">
            {SOCIALS.map((social) => (
              <li key={social.label}>
                <a
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-secondary transition hover:text-foreground"
                >
                  {social.label}
                </a>
              </li>
            ))}
          </ul>

          <figure className="mt-6 max-w-sm">
            <div className="relative aspect-[4/5] max-h-72 w-full overflow-hidden rounded-2xl border border-white/15 bg-[#0f0f13]/88 shadow-[0_0_28px_rgba(158,16,50,0.22)] backdrop-blur-xl">
              <Image
                src="/images/owner-portrait.jpg"
                alt="10KTJay — Owner & Engineer"
                fill
                sizes="(max-width: 1024px) 100vw, 24rem"
                className="object-cover object-top"
                priority={false}
              />
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#09090d]/85 via-transparent to-transparent"
                aria-hidden="true"
              />
            </div>
            <figcaption className="mt-2.5 text-sm text-[#E5E7EB]">
              10KTJay · Mixing, Mastering &amp; Remote Edits
            </figcaption>
          </figure>
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <Field label="Name" htmlFor="contact-name">
            <input
              id="contact-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              className={inputClass}
            />
          </Field>
          <Field label="Email" htmlFor="contact-email">
            <input
              id="contact-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              className={inputClass}
            />
          </Field>
          <Field label="Subject" htmlFor="contact-subject">
            <select
              id="contact-subject"
              value={subject}
              onChange={(event) => setSubject(event.target.value as typeof subject)}
              className={inputClass}
            >
              <option value="">Select a subject</option>
              {SUBJECTS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Message" htmlFor="contact-message">
            <textarea
              id="contact-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={4}
              className={inputClass}
            />
          </Field>
          {error ? <Banner tone="error">{error}</Banner> : null}
          {success ? <Banner tone="ok">{success}</Banner> : null}
          <button type="submit" className={primaryButton} disabled={pending || Boolean(success)}>
            {pending ? "Sending…" : "Send message"}
          </button>
        </form>
      </div>
    </section>
  );
}
