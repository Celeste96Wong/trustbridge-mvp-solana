import type { Metadata } from "next";
import "./globals.css";
import WalletContextProvider from "@/components/WalletContextProvider";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "TrustBridge — Get work done with people you don't yet know",
  description:
    "Post a project or offer your services, agree on terms, and let a smart contract hold the payment until the work is verified — for freelancers, agencies, and SMEs alike.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <WalletContextProvider>
          <div className="page">
            <Navbar />
            {children}
          </div>
        </WalletContextProvider>
      </body>
    </html>
  );
}
