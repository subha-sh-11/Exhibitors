import { redirect } from "next/navigation";
import { signedIn } from "@/backend/access/office";
import { SignedIn } from "@/frontend/common/OfficeRole";
import Sidebar from "@/frontend/common/Sidebar";

export default async function OfficeLayout({ children }: { children: React.ReactNode }) {
  const who = await signedIn();
  if (!who) redirect("/login");

  return (
    <SignedIn who={who}>
      <div className="flex min-h-screen flex-col md:flex-row">
        <Sidebar />
        <div className="min-w-0 flex-1 overflow-hidden">
          <main className="px-4 py-5 md:h-screen md:overflow-y-auto md:px-6 md:py-6">{children}</main>
        </div>
      </div>
    </SignedIn>
  );
}
