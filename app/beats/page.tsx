import { redirect } from "next/navigation";

/** Legacy /beats → home beat store. */
export default function BeatsRedirectPage() {
  redirect("/");
}
