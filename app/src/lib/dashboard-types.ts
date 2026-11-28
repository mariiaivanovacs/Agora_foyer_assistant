// GET /api/dashboard contract (backend: src/app/api/dashboard). Fields marked "pending" are not
// served by the backend yet; the dashboard fills them from dashboard-mock.ts and labels them "sample".

export type Topic = "schedule" | "directions" | "registration" | "faq" | "help";
export type FeedKind = "question" | "checkin" | "direction" | "help" | "update";
export type Outcome = "ok" | "checked_in" | "needs_human" | "not_found";

export type Announcement = {
  id: number;
  text: string;
  point: string | null; // null = all points
  createdAt: string;
  expiresAt: string | null;
};

export type Attendee = {
  code: string; // badge code, e.g. FY-1001 (used for POST /api/checkin)
  name: string;
  team: string | null;
  status: "in" | "not_yet" | "failed";
  checkedInAt: string | null;
  point: string | null;
  failReason?: string | null;
};

export type Scan = {
  id: number;
  at: string;
  point: string;
  ok: boolean;
  name: string | null; // matched attendee
  reason: string | null; // why it failed
  imageUrl: string | null; // camera snapshot, if the device sent one
};

export type Zone = { id: string; name: string; count: number; openHelp: number };

export type Dashboard = {
  event: { name: string; startsAt: string; endsAt: string };
  totals: {
    registered: number;
    checkedIn: number;
    openHelp: number;
    answeredWithoutStaffPct: number;
    failedCheckins?: number; // pending
  };
  arrivals: { bucketStart: string; count: number }[];
  byPoint: { pointId: string; name: string; count: number }[];
  topTopics: { topic: Topic; count: number }[];
  openCases: { id: number; category: string; description: string; point: string; createdAt: string }[];
  feed: { id: number; at: string; point: string; kind: FeedKind; text: string; outcome: Outcome }[];
  announcements?: Announcement[];
  attendees?: Attendee[]; // pending
  scans?: Scan[]; // pending
  zones?: Zone[]; // pending (needs presence per hall, not only check-in point)
};
