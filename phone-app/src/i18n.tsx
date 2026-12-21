import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type Lang = "en" | "te";

// English text is the key. Anything missing here falls back to English.
const TE: Record<string, string> = {
  Today: "ఈరోజు",
  History: "చరిత్ర",
  Help: "సహాయం",
  Shows: "షోలు",
  "{n} seats": "{n} సీట్లు",
  "{n} of {total} shows entered": "{total} షోలలో {n} నమోదు అయ్యాయి",
  Gross: "గ్రాస్",
  Nett: "నికరం",
  Audience: "ప్రేక్షకులు",
  Running: "నడుస్తోంది",
  "Week {n}": "{n}వ వారం",
  "Weeks {n}": "{n} వారాలు",
  "This week": "ఈ వారం",
  "Week so far": "వారం ఇప్పటివరకు",
  "from {date}": "{date} నుండి",
  "Previous day": "ముందు రోజు",
  "Next day": "తర్వాతి రోజు",
  "Back to today": "ఈ రోజుకు తిరిగి",
  "To enter": "నమోదు చేయాలి",
  "Not started": "ఇంకా మొదలవలేదు",
  Entered: "నమోదైంది",
  Approved: "ఆమోదించబడింది",
  "Sent back": "తిరిగి పంపబడింది",
  "Didn't run": "షో జరగలేదు",
  "Add an extra show": "అదనపు షో జోడించండి",
  "Select the movie": "సినిమాను ఎంచుకోండి",
  "Which movie played?": "ఏ సినిమా ఆడింది?",
  "Change the movie": "సినిమాను మార్చండి",
  "Wrong movie?": "తప్పు సినిమానా?",
  "Clear this show": "ఈ షోను తొలగించండి",
  Screens: "స్క్రీన్లు",
  "Day summary": "రోజు సారాంశం",
  "Admin's note": "అడ్మిన్ నోట్",
  "Send to admin": "అడ్మిన్‌కు పంపండి",
  "Save show": "షో సేవ్ చేయండి",
  "Save changes": "మార్పులు సేవ్ చేయండి",
  "Waiting for your approval": "మీ ఆమోదం కోసం",
  "Waiting for approval": "ఆమోదం కోసం వేచి ఉంది",
  Approve: "ఆమోదించండి",
  "Send back": "తిరిగి పంపండి",
  "Reopen to change it": "మార్చడానికి తిరిగి తెరవండి",
  "All theatres": "అన్ని థియేటర్లు",
  "Find a theatre": "థియేటర్ వెతకండి",
  "Resubmit show": "మళ్ళీ పంపండి",
  "Send correction": "సవరణ పంపండి",
  "This show didn't run": "ఈ షో జరగలేదు",
  "Why didn't it run?": "షో ఎందుకు జరగలేదు?",
  "No audience": "ప్రేక్షకులు లేరు",
  "Power or projector problem": "కరెంట్ లేదా ప్రొజెక్టర్ సమస్య",
  "Cancelled by the theatre": "థియేటర్ రద్దు చేసింది",
  "Other reason": "ఇతర కారణం",
  Back: "వెనక్కి",
  Locked: "లాక్ అయింది",
  "Sign out": "సైన్ అవుట్",
  Screen: "స్క్రీన్",
  "Show name": "షో పేరు",
  "Start time": "మొదలయ్యే సమయం",
  Continue: "కొనసాగించండి",
  "Coming up": "త్వరలో",
  "Close the day": "రోజు ముగించండి",
  "Day closed": "రోజు ముగిసింది",
  "Cash book": "నగదు పుస్తకం",
  "Open the cash book": "నగదు పుస్తకం తెరవండి",
  "See the day, or add money out": "రోజు చూడండి, లేదా ఖర్చు జోడించండి",
  "Opening cash": "ప్రారంభ నగదు",
  "Cash in from shows": "షోల నుండి వచ్చిన నగదు",
  "Money in": "వచ్చిన డబ్బు",
  "Money out": "వెళ్ళిన డబ్బు",
  "Add money out": "వెళ్ళిన డబ్బు జోడించండి",
  "Correct money out": "వెళ్ళిన డబ్బు సరిచేయండి",
  "Nothing went out.": "ఏమీ వెళ్ళలేదు.",
  "More went out than came in": "వచ్చిన దాని కంటే ఎక్కువ వెళ్ళింది",
  "Cash now": "ప్రస్తుత నగదు",
  "Closing cash": "ముగింపు నగదు",
  "Paid online": "ఆన్‌లైన్ చెల్లింపు",
  "Less paid online": "ఆన్‌లైన్ చెల్లింపు తీసివేసి",
  "{amount} more was paid online, so it isn't in the cash.": "మరో {amount} ఆన్‌లైన్‌లో వచ్చింది, కాబట్టి అది నగదులో లేదు.",
  Cash: "నగదు",
  Amount: "మొత్తం",
  Note: "గమనిక",
  "What was it for?": "దేనికి ఇచ్చారు?",
  "Staff wages": "సిబ్బంది జీతాలు",
  Electricity: "కరెంట్ బిల్లు",
  "Canteen stock": "క్యాంటీన్ సరుకు",
  "Repairs and diesel": "మరమ్మతులు, డీజిల్",
  "Handed to the office": "ఆఫీసుకు ఇచ్చింది",
  "Remove this": "దీన్ని తీసివేయండి",
  "Yes, remove it": "అవును, తీసివేయండి",
  "Keep it": "ఉంచండి",
  Profile: "ప్రొఫైల్",
  "Call the admin": "అడ్మిన్‌కు కాల్ చేయండి",
  "The admin": "అడ్మిన్",
  Admin: "అడ్మిన్",
  Manager: "మేనేజర్",
  "Fix these first": "ముందు వీటిని సరిచేయండి",
  "You're up to date": "అన్నీ నమోదు అయ్యాయి",
  "Your theatres": "మీ థియేటర్లు",
  "How to": "ఎలా చేయాలి",
  Report: "రిపోర్ట్",
  "Daily report": "రోజువారీ రిపోర్ట్",
  Collected: "వసూలు",
  "Show collection": "షో వసూలు",
  Tickets: "టిక్కెట్లు",
  Canteen: "క్యాంటీన్",
  Parking: "పార్కింగ్",
  Other: "ఇతర",
  "Other income": "ఇతర ఆదాయం",
  Sold: "అమ్మినవి",
  "3D show": "3D షో",
  "Other collections": "ఇతర వసూళ్లు",
  Total: "మొత్తం",
  Cancel: "రద్దు",
  Yesterday: "నిన్న",
  "1 show": "1 షో",
  "{n} shows": "{n} షోలు",
};

type Vars = Record<string, string | number>;
export type T = (text: string, vars?: Vars) => string;

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: T } | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>("en");
  const t = useCallback<T>(
    (text, vars) => {
      const base = lang === "te" ? (TE[text] ?? text) : text;
      return vars ? base.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? "")) : base;
    },
    [lang],
  );
  const value = useMemo(() => ({ lang, setLang, t }), [lang, t]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang must be used inside LangProvider");
  return ctx;
}

export const useT = () => useLang().t;
