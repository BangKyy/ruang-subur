import type { Metadata } from "next";
import { KioskClient } from "./KioskClient";

export const metadata: Metadata = { title: "Kios", robots: { index: false, follow: false } };

export default function Kios() {
  return <KioskClient idleSeconds={60} />;
}
