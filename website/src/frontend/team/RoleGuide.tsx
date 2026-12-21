import { card, td, th } from "@/frontend/common/ui";
import { ABILITIES, ROLES, type Role } from "@/shared/roles";

const COLUMNS: Role[] = ["admin", "manager"];

/** The two roles, and what each can do. */
export default function RoleGuide() {
  return (
    <section className="space-y-3">
      <h3 className="text-base font-semibold text-strong">The two roles</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {COLUMNS.map((r) => (
          <div key={r} className={`${card} px-4 py-3 text-sm`}>
            <p className="font-semibold text-strong">{ROLES[r].name}</p>
            <p className="text-faint">{ROLES[r].who}. {ROLES[r].where}.</p>
            <p className="mt-1 text-body">{ROLES[r].job}</p>
          </div>
        ))}
      </div>
      {/* relative keeps the hidden Yes and No inside the part that scrolls. */}
      <div className={`${card} relative overflow-x-auto`}>
        <table className="w-full">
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
                    {a.who.includes(r) ? (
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
