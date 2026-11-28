import Scanner from "@/components/kiosk/Scanner";

export default async function ScanPage({ params }: { params: Promise<{ point: string }> }) {
  const { point } = await params;
  return <Scanner point={point} />;
}
