import { redirect } from "next/navigation";
import { signedIn } from "@/lib/office";

// Pages only the admin can open.
export default async function AdminOnly({ children }: { children: React.ReactNode }) {
  const who = await signedIn();
  if (!who?.admin) redirect(who ? "/admin/dashboard" : "/login");
  return children;
}
