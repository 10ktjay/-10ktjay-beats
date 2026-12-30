import { Fragment, type ReactNode } from "react";
import { parseAgreement, safeAgreementHref } from "@/lib/studio/agreement";

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    const href = link ? safeAgreementHref(link[2]) : "";
    if (link && href) {
      return (
        <a key={i} href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          {link[1]}
        </a>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

/** Renders agreement Markdown as React nodes. Raw HTML is never injected. */
export function AgreementBody({ body }: { body: string }) {
  return (
    <div className="space-y-3 text-sm leading-6 text-[#D1D5DB]">
      {parseAgreement(body).map((block, i) =>
        block.kind === "h" ? (
          <h3 key={i} className="pt-2 font-display text-base font-semibold text-white">
            {inline(block.text)}
          </h3>
        ) : block.kind === "ul" ? (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {block.items.map((item, j) => (
              <li key={j}>{inline(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{inline(block.text)}</p>
        ),
      )}
    </div>
  );
}
