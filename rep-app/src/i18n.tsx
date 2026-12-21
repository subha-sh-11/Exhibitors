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
  "Office note": "ఆఫీస్ నోట్",
  "Send to office": "ఆఫీస్‌కు పంపండి",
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
  Profile: "ప్రొఫైల్",
  "Call the office": "ఆఫీస్‌కు కాల్ చేయండి",
  "The office": "ఆఫీస్",
  Representative: "ప్రతినిధి",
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
  "Add a seat class": "సీటు క్లాస్ జోడించండి",
  Canteen: "క్యాంటీన్",
  Parking: "పార్కింగ్",
  Other: "ఇతర",
  "Other income": "ఇతర ఆదాయం",
  Price: "ధర",
  Sold: "అమ్మినవి",
  Vehicles: "వాహనాలు",
  Number: "సంఖ్య",
  "Add an item": "వస్తువు జోడించండి",
  "Add a vehicle type": "వాహన రకం జోడించండి",
  "Add other income": "ఇతర ఆదాయం జోడించండి",
  Add: "జోడించండి",
  Cancel: "రద్దు",
  Yesterday: "నిన్న",
  "1 show": "1 షో",
  "{n} shows": "{n} షోలు",
  "{n} spaces": "{n} స్థలాలు",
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
