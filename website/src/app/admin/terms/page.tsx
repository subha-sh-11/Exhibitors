"use client";

import { useState } from "react";
import type { TermsPage } from "@/backend/sharing/store";
import { useApi } from "@/frontend/common/api";
import { Notice, PageHead, Segmented } from "@/frontend/common/ui";
import RentGrid from "@/frontend/terms/RentGrid";
import Rules from "@/frontend/terms/Rules";
import TryIt from "@/frontend/terms/TryIt";

type Tab = "rules" | "rents" | "try";

/** The terms with distributors: the rules that split each show's net, the rents they look at, and a place to try them. */
export default function TermsPageView() {
  const [tab, setTab] = useState<Tab>("rules");
  const { data, error, load } = useApi<TermsPage>("/api/terms");

  return (
    <div className="space-y-5">
      <PageHead title="Terms with distributors">
        What each distributor gets from a show&rsquo;s ticket money. The daily report follows these.
      </PageHead>
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          ["rules", `Rules${data ? ` · ${data.rules.length}` : ""}`],
          ["rents", "Rents"],
          ["try", "Try it"],
        ]}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {!data && !error && <p className="text-sm text-faint">Loading…</p>}
      {data && tab === "rules" && <Rules data={data} reload={load} />}
      {data && tab === "rents" && <RentGrid data={data} reload={load} />}
      {data && tab === "try" && <TryIt data={data} />}
    </div>
  );
}
