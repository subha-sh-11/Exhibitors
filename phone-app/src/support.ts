import { Linking } from "react-native";
import { api } from "./api";
import { useAuth } from "./auth";
import { useLoad } from "./useLoad";

// Used until an admin sets who to call, on the website's Managers page. Set EXPO_PUBLIC_SUPPORT_PHONE
// when building to change it without editing code.
const SUPPORT_PHONE = process.env.EXPO_PUBLIC_SUPPORT_PHONE || "";

/** Who's signed in, their theatres and who to call, loaded again when the screen opens: an admin may have changed them. */
export function useMe() {
  const { me } = useAuth();
  const { data } = useLoad(() => api.me(), `me|${me?.user.id ?? ""}`);
  return data ?? me;
}

export const useIsAdmin = () => useAuth().me?.user.role === "admin";

/** Who a manager calls for help, and what opens the phone's dialler with their number. */
export function useHelp() {
  const help = useMe()?.help;
  const phone = help?.phone || SUPPORT_PHONE;
  return {
    name: help?.name ?? "",
    phone,
    call: phone ? () => void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`) : undefined,
  };
}
