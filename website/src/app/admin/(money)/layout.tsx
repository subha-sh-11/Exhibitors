import OnlyFor from "@/app/admin/OnlyFor";

// The bank: whoever handles the money.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <OnlyFor rights={["money"]}>{children}</OnlyFor>;
}
