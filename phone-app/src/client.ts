// Shared by the API client and the auth provider, so neither imports the other.
import { clearLoadCache } from "./loadCache";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  // Signing in or out never shows the last person's data.
  if (token !== authToken) clearLoadCache();
  authToken = token;
}
export function getAuthToken() {
  return authToken;
}
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}
export function unauthorized() {
  onUnauthorized?.();
}
