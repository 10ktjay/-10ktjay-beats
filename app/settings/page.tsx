import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Settings",
  description: "Account settings for 10K UNDERGROUNDMIX.",
};

export default function SettingsPage() {
  redirect("/account");
}
