import { redirect } from "next/navigation";

/** Old Beats catalog URL — merged into Vault. */
export default function BeatsPage() {
  redirect("/vault?tab=beats");
}
