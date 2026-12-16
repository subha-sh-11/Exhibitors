import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { signedIn } from "@/backend/access/office";
import { can, type Right } from "@/shared/roles";

/** Pages for roles with one of these rights. Anyone else goes to the dashboard. */
export default async function OnlyFor({ rights, children }: { rights: Right[]; children: ReactNode }) {
  const who = await signedIn();
  if (!who) redirect("/login");
  if (!can(who.role, ...rights)) redirect("/admin/dashboard");
  return children;
}
