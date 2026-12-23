import React from "react";
import { AdminDashboard } from "@/components/AdminDashboard";
import { SITE_CONFIG } from "@/data/site";

export const metadata = {
  title: `Configuración | Panel de ${SITE_CONFIG.brandName}`,
  robots: { index: false, follow: false },
};

export default function AdminConfigPage() {
  return <AdminDashboard initialTab="setup" />;
}
