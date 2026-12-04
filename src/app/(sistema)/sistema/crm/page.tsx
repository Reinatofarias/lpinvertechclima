import type { Metadata } from "next";
import Funil from "@/components/sistema/crm/Funil";

export const metadata: Metadata = { title: "Funil de leads" };

export default function CrmPage() {
  return <Funil />;
}
