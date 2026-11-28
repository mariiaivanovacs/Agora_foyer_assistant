import Link from "next/link";
import { Mark } from "@/components/kiosk/Mark";

export default function Home() {
  // Start page shows only the dashboard (Maria, demo). The other pages still work at their own
  // addresses: /kiosk/entrance, /kiosk/level2, /scan/entrance, /badges.
  const links = [
    { href: "/dashboard", label: "Organizer dashboard", note: "Live arrivals and open cases" },
  ];
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <div className="mb-8 flex items-center gap-4">
        <Mark size={56} color="var(--cobalt)" />
        <div>
          <h1 className="font-display text-5xl font-extrabold tracking-tight">foyer</h1>
          <p className="text-xl text-slate">Set up a front desk anywhere.</p>
        </div>
      </div>
      <ul className="space-y-3">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="block rounded-2xl border border-line bg-card px-5 py-4 hover:border-cobalt">
              <div className="text-xl font-bold text-cobalt">{l.label}</div>
              <div className="text-slate">{l.note}</div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
