import OnlyFor from "@/app/admin/OnlyFor";

// Distributors and bookings: whoever makes the deals, or pays for them.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <OnlyFor rights={["run", "money"]}>{children}</OnlyFor>;
}
