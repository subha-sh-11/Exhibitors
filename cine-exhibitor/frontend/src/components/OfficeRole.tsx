"use client";

import { createContext, useContext, type ReactNode } from "react";

const Role = createContext(false);

export function OfficeRole({ admin, children }: { admin: boolean; children: ReactNode }) {
  return <Role.Provider value={admin}>{children}</Role.Provider>;
}

/** Whether the person signed in is the admin. Users only look, so pages hide what they can't do. */
export const useIsAdmin = () => useContext(Role);
