import "./global.css";
import { RootProvider } from "fumadocs-ui/provider/next";

export const metadata = {
  metadataBase: new URL("https://screenshot-studio-wheat.vercel.app"),
  icons: { icon: "/icon.svg", apple: "/icon-180.png" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <RootProvider
          theme={{
            storageKey: "screenshot-studio-landing-theme",
            defaultTheme: "system",
          }}
          search={{ options: { type: "static", api: "/search.json" } }}
        >
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
