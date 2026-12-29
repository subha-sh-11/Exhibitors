import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cine Exhibitors",
  description: "Canteen, parking and other income for every show",
};

const themeScript = `
(function(){
  try {
    var t = localStorage.getItem('svf.theme') || 'light';
    document.documentElement.setAttribute('data-theme', t);
  } catch (e) {}               
})();
`;

export default function RootLayout({
  children,     
}: {          
  children: React.ReactNode;
}) {       
  return (
    // The script below sets light or dark before React starts, so data-theme is meant to differ.
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
