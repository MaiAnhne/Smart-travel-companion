import { redirect } from "next/navigation";
import { homePath } from "../home-path";

export default async function LegacyPage({ searchParams }) {
  redirect(homePath("/calendar", await searchParams));
}
