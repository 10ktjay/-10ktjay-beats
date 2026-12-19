import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Profile",
  description: "Your 10K UNDERGROUNDMIX profile and account settings.",
};

export default function ProfilePage() {
  redirect("/account");
}
