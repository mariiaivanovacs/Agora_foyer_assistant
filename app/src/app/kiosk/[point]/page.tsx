import Kiosk from "@/components/kiosk/Kiosk";

export default async function KioskPage({ params }: { params: Promise<{ point: string }> }) {
  const { point } = await params;
  return <Kiosk point={point} />;
}
