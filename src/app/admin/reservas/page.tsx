import React from "react";
import { AdminDashboard } from "@/components/AdminDashboard";
import { SITE_CONFIG } from "@/data/site";

export const metadata = {
  title: `Reservas | Panel de ${SITE_CONFIG.brandName}`,
  robots: { index: false, follow: false },
};

export default function AdminBookingsPage() {
  return <AdminDashboard initialTab="bookings" />;
}
