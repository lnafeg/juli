import React from "react";
import { AdminDashboard } from "@/components/AdminDashboard";
import { SITE_CONFIG } from "@/data/site";

export const metadata = {
  title: `Sesiones y tributo | Panel de ${SITE_CONFIG.brandName}`,
  robots: { index: false, follow: false },
};

export default function AdminSessionsPage() {
  return <AdminDashboard initialTab="sessions" />;
}
