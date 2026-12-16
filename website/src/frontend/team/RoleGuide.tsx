import { card, td, th } from "@/frontend/common/ui";
import { ABILITIES, abilityOf, OFFICE_ROLES, ROLES, type AnyRole } from "@/shared/roles";

const FLOW: { role: AnyRole; does: string }[] = [
  { role: "rep", does: "sends each show from the phone app as soon as it ends" },
  { role: "manager", does: "approves the show, or sends it back with a note" },
  { role: "accountant", does: "pays the distributor and checks the bank" },
];
const COLUMNS: AnyRole[] = ["rep", ...OFFICE_ROLES.filter((r) => r !== "admin"), "admin"];

/** How a show passes from one role to the next, and what each role can do. */
export default function RoleGuide() {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-base font-semibold text-strong">How the roles work together</h3>
        <p className="mt-0.5 max-w-2xl text-sm text-faint">
          The admin can do every step, so you can start alone and hand over a part when you add someone.
        </p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        {FLOW.map((f, i) => (
          <li key={f.role} className={`${card} flex gap-3 px-4 py-3`}>
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-semibold text-white">{i + 1}</span>
            <p className="text-sm text-body">
              <b className="font-semibold text-strong">{ROLES[f.role].name}</b> {f.does}
            </p>
          </li>
        ))}
      </ol>
      {/* relative keeps the hidden Yes and No inside the part that scrolls. */}
      <div className={`${card} relative overflow-x-auto`}>
        <table className="w-full min-w-[720px]">
          <thead>
            <tr className="border-b border-line">
              <th className={th}>Can they…</th>
              {COLUMNS.map((r) => <th key={r} className={`${th} !text-center`}>{ROLES[r].name}</th>)}
            </tr>
          </thead>
          <tbody>
            {ABILITIES.map((a) => (
              <tr key={a.what} className="border-b border-line last:border-0">
                <td className={td}>{a.what}</td>
                {COLUMNS.map((r) => (
                  <td key={r} className={`${td} text-center`}>
                    {abilityOf(r, a.right) ? (
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">✓<span className="sr-only"> Yes</span></span>
                    ) : (
                      <span className="sr-only">No</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
