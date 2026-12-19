import { redirect } from "next/navigation";

export default function QaRedirectPage() {
  redirect("/react?tab=qa");
}
