import { redirect } from "next/navigation";

/** Legacy /book → homepage Book Me. Query strings are preserved via next.config redirects. */
export default function BookRedirectPage() {
  redirect("/");
}
