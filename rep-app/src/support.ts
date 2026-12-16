import { Linking } from "react-native";

// The office's customer care number, shown on Profile and Help. Set EXPO_PUBLIC_SUPPORT_PHONE
// when building to change it without editing code.
export const SUPPORT_PHONE = process.env.EXPO_PUBLIC_SUPPORT_PHONE || "";

/** Opens the phone's dialler with the customer care number. */
export function callSupport() {
  if (SUPPORT_PHONE) void Linking.openURL(`tel:${SUPPORT_PHONE.replace(/[^\d+]/g, "")}`);
}
