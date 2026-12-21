"use client";

/** Saves a file one of our own routes makes. Throws an Error whose message can be shown as it is. */
export async function downloadFile(path: string, name: string) {
  const res = await fetch(path, { cache: "no-store" }).catch(() => {
    throw new Error("Can't reach the server. Check your connection and try again.");
  });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Sign in again.");
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Something went wrong. Try again.");
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
