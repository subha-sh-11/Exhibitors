"use client";

import { createContext, useContext, type ReactNode } from "react";
import { can, type OfficeRole, type Right } from "@/shared/roles";

type Who = { email: string; name: string; role: OfficeRole };
const Signed = createContext<Who>({ email: "", name: "", role: "viewer" });

export function SignedIn({ who, children }: { who: Who; children: ReactNode }) {
  return <Signed.Provider value={who}>{children}</Signed.Provider>;
}

/** The person signed in. */
export const useWho = () => useContext(Signed);
/** Whether their role has one of these rights, so a page hides what they can't do. The server checks too. */
export const useCan = (...anyOf: Right[]) => can(useWho().role, ...anyOf);
