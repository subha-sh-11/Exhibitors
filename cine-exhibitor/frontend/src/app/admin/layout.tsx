import { redirect } from "next/navigation";
import { OfficeRole } from "@/components/OfficeRole";
import Sidebar from "@/components/Sidebar";
import { signedIn } from "@/lib/office";

export default async function OfficeLayout({ children }: { children: React.ReactNode }) {
  const who = await signedIn();
  if (!who) redirect("/login");

  return (
    <OfficeRole admin={who.admin}>
      <div className="flex min-h-screen flex-col md:flex-row">
        <Sidebar email={who.email} admin={who.admin} />
        <div className="min-w-0 flex-1 overflow-hidden">
          <main className="px-4 py-5 md:h-screen md:overflow-y-auto md:px-6 md:py-6">{children}</main>
        </div>
      </div>
    </OfficeRole>
  );
}
