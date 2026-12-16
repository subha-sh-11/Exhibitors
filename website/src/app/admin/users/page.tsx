import { redirect } from "next/navigation";

// Everyone is on one page now. This keeps old links working.
export default function Moved() {
  redirect("/admin/team");
}
