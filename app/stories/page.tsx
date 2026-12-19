import { redirect } from "next/navigation";

export default function StoriesRedirectPage() {
  redirect("/react?tab=stories");
}
