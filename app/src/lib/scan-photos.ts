import sharp from "sharp";
import { db } from "./db";

// Camera photo of each QR scan, so organizers can see a scan really happened.
// Decision (Maria, 2026-11-28): show the full camera photo. Limits that keep it safe:
// in server memory only (never on disk or in the DB), shrunk to 480 px, deleted after 10 minutes,
// served to organizers only (GET /api/scans/:id/photo).

const TTL_MS = 10 * 60_000;
const MAX = 50;

type Photo = { jpeg: Buffer; at: number };
declare global {
  var __foyerScanPhotos: Map<number, Photo> | undefined;
}
const photos = (globalThis.__foyerScanPhotos ??= new Map<number, Photo>());

function sweep() {
  const now = Date.now();
  for (const [id, p] of photos) if (now - p.at > TTL_MS) photos.delete(id);
  while (photos.size > MAX) photos.delete(photos.keys().next().value as number);
}

/** Attach a camera frame to the scan row that was just written for this point. Never throws. */
export async function attachPhotoToLatestScan(pointId: string | null, frame: Buffer): Promise<void> {
  try {
    const row = db()
      .prepare("SELECT id FROM scan WHERE reception_point_id IS ? ORDER BY id DESC LIMIT 1")
      .get(pointId) as { id: number } | undefined;
    if (!row) return;
    const jpeg = await sharp(frame).rotate().resize({ width: 480, withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
    photos.set(row.id, { jpeg, at: Date.now() });
    sweep();
  } catch {
    // A bad frame must never break check-in.
  }
}

/** data:image/jpeg;base64,... from the browser scanner -> Buffer */
export function dataUrlToBuffer(s: unknown): Buffer | null {
  if (typeof s !== "string") return null;
  const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(s);
  if (!m || m[1].length > 2_000_000) return null;
  return Buffer.from(m[1], "base64");
}

export function getPhoto(id: number): Buffer | null {
  sweep();
  return photos.get(id)?.jpeg ?? null;
}

export function hasPhoto(id: number): boolean {
  const p = photos.get(id);
  return !!p && Date.now() - p.at <= TTL_MS;
}
