import React from "react";
import { AccountPortal } from "@/components/AccountPortal";
import { SITE_CONFIG } from "@/data/site";

export const metadata = {
  title: `Mi acceso post-pago | ${SITE_CONFIG.brandName}`,
  robots: { index: false, follow: false },
};

export default function MiAccesoPage() {
  return <AccountPortal />;
}
