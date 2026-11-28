import type { Attendee, Dashboard } from "./dashboard-types";

// Realistic sample: ~50 attendees, 2 reception points, a morning arrival curve, 3 open cases.
// Used when /api/dashboard is missing (404 / network error) and for fields the backend doesn't serve yet.

function at(minAgo: number): string {
  return new Date(Date.now() - minAgo * 60_000).toISOString();
}

const NAMES = [
  "Aina Rahman", "Nur Aisyah", "Daniel Wong", "Priya Nair", "Hafiz Ismail", "Mei Ling Tan", "Arjun Pillai",
  "Siti Zulaikha", "Jason Lim", "Farah Hassan", "Kumar Selvam", "Chloe Ng", "Amir Yusof", "Divya Menon",
  "Ethan Chong", "Nurul Huda", "Ravi Shankar", "Hannah Goh", "Irfan Zaki", "Wei Jie Ong", "Laila Karim",
  "Marcus Teo", "Sarah Abdullah", "Vikram Rao", "Yasmin Aziz", "Kevin Loh", "Aisha Noor", "Brandon Yap",
  "Deepa Krishnan", "Faiz Rosli", "Grace Lau", "Haziq Omar", "Ivy Chan", "Jun Hao Lee", "Kavitha Raj",
  "Luqman Hakim", "Michelle Koh", "Nabil Rahim", "Olivia Tan", "Prakash Muthu", "Qistina Azmi", "Ryan Ho",
  "Shafiq Amin", "Tanya Lim", "Umar Faruq", "Vanessa Wee", "Wan Aiman", "Xin Yi Chua", "Yusuf Ali", "Zara Iskandar",
];

function attendees(): Attendee[] {
  return NAMES.map((name, i) => {
    const code = `FY-${1001 + i}`;
    const team = `T-${String((i % 14) + 1).padStart(2, "0")}`;
    if (i === 2 || i === 27) {
      return { code, name, team, status: "failed", checkedInAt: null, point: "Main entrance", failReason: i === 2 ? "QR not found" : "Blurry, retry" };
    }
    if (i < 42 && i !== 1) {
      return { code, name, team, status: "in", checkedInAt: at(70 - i * 1.5), point: i % 3 === 1 ? "Level 2 lobby" : "Main entrance" };
    }
    return { code, name, team, status: "not_yet", checkedInAt: null, point: null };
  });
}

const CURVE = [2, 4, 7, 11, 9, 5, 3, 1, 0];

export function dashboardMock(): Dashboard {
  const start = Date.now() - CURVE.length * 10 * 60_000;
  const list = attendees();
  const checkedIn = list.filter((a) => a.status === "in").length;
  return {
    event: { name: "Physical AI Hackathon Malaysia", startsAt: new Date(start).toISOString(), endsAt: at(-480) },
    totals: { registered: list.length, checkedIn, openHelp: 3, answeredWithoutStaffPct: 78, failedCheckins: 4 },
    arrivals: CURVE.map((count, i) => ({ bucketStart: new Date(start + i * 600_000).toISOString(), count })),
    byPoint: [
      { pointId: "entrance", name: "Main entrance", count: 27 },
      { pointId: "level2", name: "Level 2 lobby", count: 13 },
    ],
    topTopics: [
      { topic: "schedule", count: 24 },
      { topic: "directions", count: 17 },
      { topic: "registration", count: 9 },
      { topic: "faq", count: 7 },
      { topic: "help", count: 3 },
    ],
    openCases: [
      { id: 14, category: "registration", description: "Signed up with uni email, QR says not found.", point: "Main entrance", createdAt: at(2) },
      { id: 13, category: "access", description: "Needs wheelchair access to Room 204.", point: "Level 2 lobby", createdAt: at(6) },
      { id: 12, category: "lost item", description: "Lost a laptop charger near the stage.", point: "Main entrance", createdAt: at(11) },
    ],
    feed: [
      { id: 40, at: at(0.5), point: "Main entrance", kind: "checkin", text: "Aina R. checked in", outcome: "checked_in" },
      { id: 39, at: at(1), point: "Level 2 lobby", kind: "direction", text: "Where is the robotics lab?", outcome: "ok" },
      { id: 38, at: at(3), point: "Main entrance", kind: "checkin", text: "QR not found", outcome: "not_found" },
      { id: 37, at: at(4), point: "Main entrance", kind: "update", text: "Lunch moved to 13:15", outcome: "ok" },
      { id: 36, at: at(4.5), point: "Main entrance", kind: "question", text: "When is lunch?", outcome: "ok" },
      { id: 35, at: at(6), point: "Level 2 lobby", kind: "help", text: "Wheelchair access to Room 204", outcome: "needs_human" },
    ],
    announcements: [
      { id: 2, text: "Lunch moved to 13:15, Level 2 cafe", point: null, createdAt: at(20), expiresAt: null },
      { id: 1, text: "Robotics lab is Room 3.12", point: "level2", createdAt: at(36), expiresAt: at(-30) },
    ],
    attendees: list,
    scans: [
      { id: 6, at: at(0.5), point: "Main entrance", ok: true, name: "Aina Rahman", reason: null, imageUrl: null },
      { id: 5, at: at(3), point: "Main entrance", ok: false, name: null, reason: "Not on list", imageUrl: null },
      { id: 4, at: at(5), point: "Level 2 lobby", ok: true, name: "Priya Nair", reason: null, imageUrl: null },
      { id: 3, at: at(7), point: "Main entrance", ok: false, name: null, reason: "Blurry, retry", imageUrl: null },
      { id: 2, at: at(11), point: "Main entrance", ok: true, name: "Hafiz Ismail", reason: null, imageUrl: null },
    ],
    zones: [
      { id: "lobby", name: "Lobby", count: 18, openHelp: 2 },
      { id: "hallA", name: "Hall A · Stage", count: 14, openHelp: 0 },
      { id: "hallB", name: "Hall B · Workshops", count: 10, openHelp: 1 },
    ],
  };
}

/** An empty event (0 check-ins), for checking empty states: /dashboard?demo=empty */
export function dashboardEmpty(): Dashboard {
  const d = dashboardMock();
  return {
    ...d,
    totals: { registered: 50, checkedIn: 0, openHelp: 0, answeredWithoutStaffPct: 0, failedCheckins: 0 },
    arrivals: [],
    byPoint: d.byPoint.map((p) => ({ ...p, count: 0 })),
    topTopics: [],
    openCases: [],
    feed: [],
    announcements: [],
    attendees: d.attendees!.map((a) => ({ ...a, status: "not_yet", checkedInAt: null, point: null })),
    scans: [],
    zones: d.zones!.map((z) => ({ ...z, count: 0, openHelp: 0 })),
  };
}
