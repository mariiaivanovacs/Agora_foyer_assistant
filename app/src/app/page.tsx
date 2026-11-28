import Link from "next/link";
import { Mark } from "@/components/kiosk/Mark";

export default function Home() {
  const links = [
    { href: "/kiosk/entrance", label: "Kiosk · Main entrance", note: "Voice + text front desk" },
    { href: "/kiosk/level2", label: "Kiosk · Level 2 lobby", note: "Second reception point" },
    { href: "/scan/entrance", label: "QR scanner", note: "Browser camera as the reader" },
    { href: "/dashboard", label: "Organizer dashboard", note: "Live arrivals and open cases" },
    { href: "/badges", label: "Test badges", note: "Show or download attendee QR codes" },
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
