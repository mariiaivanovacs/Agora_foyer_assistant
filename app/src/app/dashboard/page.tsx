import type { Metadata } from "next";
import Dashboard from "@/components/dashboard/Dashboard";
import "./dashboard.css";

export const metadata: Metadata = { title: "Foyer · Organizer dashboard" };

// ?demo=sample shows mock data, ?demo=empty shows an event with 0 check-ins.
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const { demo } = await searchParams;
  return <Dashboard demo={demo} />;
}
