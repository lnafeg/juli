import React from "react";
import { AdminInviteClaim } from "@/components/AdminInviteClaim";
import { SITE_CONFIG } from "@/data/site";

export const metadata = {
  title: `Activar acceso | ${SITE_CONFIG.brandName}`,
  robots: { index: false, follow: false },
};

export default function AdminInvitePage() {
  return <AdminInviteClaim />;
}
