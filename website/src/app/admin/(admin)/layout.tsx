import OnlyFor from "@/app/admin/OnlyFor";

// Sign-in history: whoever decides who can sign in.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <OnlyFor rights={["team"]}>{children}</OnlyFor>;
}
