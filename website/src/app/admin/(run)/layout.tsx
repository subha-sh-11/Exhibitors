import OnlyFor from "@/app/admin/OnlyFor";

// Theatres and the team: whoever runs the theatres.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <OnlyFor rights={["run"]}>{children}</OnlyFor>;
}
