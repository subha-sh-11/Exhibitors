import { Linking } from "react-native";
import { api } from "./api";
import { useAuth } from "./auth";
import { useLoad } from "./useLoad";

// Used until the office sets who to call, on the website's Team page. Set EXPO_PUBLIC_SUPPORT_PHONE
// when building to change it without editing code.
const SUPPORT_PHONE = process.env.EXPO_PUBLIC_SUPPORT_PHONE || "";

/** The rep, their theatres and office contact, loaded again when the screen opens: the office may have changed them. */
export function useMe() {
  const { me } = useAuth();
  const { data } = useLoad(() => api.me(), `me|${me?.rep.id ?? ""}`);
  return data ?? me;
}

/** Who the rep calls for help, and what opens the phone's dialler with their number. */
export function useOffice() {
  const office = useMe()?.office;
  const phone = office?.phone || SUPPORT_PHONE;
  return {
    name: office?.name ?? "",
    phone,
    call: phone ? () => void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`) : undefined,
  };
}
