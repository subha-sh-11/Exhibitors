"use client";

import { createContext, useContext, type ReactNode } from "react";

type Who = { email: string; name: string };
const Signed = createContext<Who>({ email: "", name: "" });

export function SignedIn({ who, children }: { who: Who; children: ReactNode }) {
  return <Signed.Provider value={who}>{children}</Signed.Provider>;
}

/** The admin signed in. */
export const useWho = () => useContext(Signed);
