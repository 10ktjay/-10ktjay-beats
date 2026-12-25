import { redirect } from "next/navigation";

export default function MixingRedirectPage() {
  redirect("/book?tab=mix");
}
