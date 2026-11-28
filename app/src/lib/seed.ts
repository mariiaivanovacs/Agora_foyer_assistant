import type Database from "better-sqlite3";
import crypto from "node:crypto";

// Demo event. Times are built for "today" in Kuala Lumpur (UTC+8) so that
// "what's next?" works on the day of the demo. Re-seed from /setup on another day.

const NAMES = [
  "Aisha Rahman", "Wei Jie Tan", "Priya Nair", "Hafiz Ismail", "Mei Ling Wong", "Arjun Menon",
  "Nur Aina Zulkifli", "Jason Lim", "Siti Hajar", "Daniel Ong", "Kavitha Raj", "Amir Hakim",
  "Chloe Teo", "Farah Nadia", "Ravi Shankar", "Hui Min Lee", "Irfan Azmi", "Grace Chong",
  "Zainab Yusof", "Kelvin Ng", "Anjali Pillai", "Syafiq Rosli", "Joanne Lau", "Muhammad Danish",
  "Sarah Goh", "Vikram Das", "Nurul Izzah", "Ethan Koh", "Deepa Krishnan", "Haziq Rahim",
  "Rachel Yap", "Adam Firdaus", "Li Na Chen", "Suresh Kumar", "Alya Sofea", "Marcus Chua",
  "Divya Ramesh", "Iman Hakimi", "Ying Xuan Ho", "Hannah Abdullah", "Bryan Loh", "Lakshmi Iyer",
  "Aqil Hamzah", "Natalie Soh", "Kumar Selvam", "Balqis Amani", "Jun Hao Teh", "Meera Varma",
];

// Stable per code, so printed badges keep working after a re-seed.
function token(code: string): string {
  return crypto.createHmac("sha256", process.env.BADGE_SECRET || "foyer-demo-badges").update(code).digest("base64url").slice(0, 16);
}

function myt(hour: number, minute = 0): string {
  // Today's date in Kuala Lumpur, at hour:minute local time, as ISO UTC.
  const now = new Date();
  const kl = new Date(now.getTime() + 8 * 3600_000);
  const y = kl.getUTCFullYear();
  const m = kl.getUTCMonth();
  const d = kl.getUTCDate();
  return new Date(Date.UTC(y, m, d, hour - 8, minute)).toISOString();
}

export function seedDemo(d: Database.Database) {
  const tx = d.transaction(() => {
    d.exec(
      "DELETE FROM scan; DELETE FROM announcement; DELETE FROM device_screen; DELETE FROM help_request; DELETE FROM interaction; DELETE FROM check_in; DELETE FROM schedule_item; DELETE FROM place; DELETE FROM knowledge; DELETE FROM reception_point; DELETE FROM attendee; DELETE FROM event;",
    );

    d.prepare(
      "INSERT INTO event (id, name, description, starts_at, ends_at, organizer_contact) VALUES (1,?,?,?,?,?)",
    ).run(
      "Physical AI Hackathon Malaysia",
      "Conversational AI meets Physical AI. One day of building voice agents for real devices.",
      myt(8, 30),
      myt(20, 0),
      "Organizers wear yellow lanyards. Help desk is at the main entrance, next to registration.",
    );

    const insA = d.prepare(
      "INSERT INTO attendee (event_id, name, email, ticket_token, short_code) VALUES (1,?,?,?,?)",
    );
    NAMES.forEach((name, i) => {
      const email = name.toLowerCase().replace(/[^a-z]+/g, ".") + "@example.com";
      const code = `FY-${String(1001 + i * 37).padStart(4, "0")}`;
      insA.run(name, email, token(code), code);
    });

    const insP = d.prepare("INSERT INTO reception_point (id, event_id, name, location) VALUES (?,1,?,?)");
    insP.run("entrance", "Main entrance", "Ground floor, by the glass doors");
    insP.run("level2", "Level 2 lobby", "Level 2, outside the workshop rooms");

    const insPlace = d.prepare("INSERT INTO place (event_id, name, aliases, directions) VALUES (1,?,?,?)");
    insPlace.run(
      "Hall A (main stage)",
      "main hall, hall a, stage, keynote, opening, judging, demo, pitches, closing",
      "1. From the entrance, walk straight past registration.\n2. Hall A is the big double door at the end of the corridor.",
    );
    insPlace.run(
      "Room 204 (AI workshop)",
      "ai workshop, workshop, room 204, agora workshop, voice agent workshop",
      "1. Take the lift or stairs to Level 2.\n2. Turn left after the lift.\n3. Room 204 is the third door on your right.",
    );
    insPlace.run(
      "Room 205 (hardware lab)",
      "hardware lab, hardware, room 205, soldering, devices, esp32, mosaico",
      "1. Take the lift to Level 2.\n2. Turn left after the lift.\n3. Room 205 is the fourth door on your right, next to Room 204.",
    );
    insPlace.run(
      "Food court",
      "food, lunch, dinner, snacks, coffee, cafeteria, pantry, drinks",
      "1. From the entrance, turn right.\n2. Walk to the end of the corridor.\n3. The food court is through the open doors on your left.",
    );
    insPlace.run(
      "Toilets",
      "toilet, toilets, restroom, bathroom, washroom, surau, prayer room",
      "1. Toilets are next to the lifts on every floor.\n2. The prayer room (surau) is on Level 2, opposite Room 205.",
    );
    insPlace.run(
      "Help desk",
      "help desk, organizers, organiser, info, information, lost and found, registration",
      "1. The help desk is at the main entrance, right next to registration.\n2. Look for the yellow lanyards.",
    );

    const insK = d.prepare("INSERT INTO knowledge (event_id, kind, title, body, keywords) VALUES (1,?,?,?,?)");
    insK.run(
      "faq",
      "Wi-Fi",
      "Network: PAIH-Guest. The password is printed on the back of your badge.",
      "wifi, wi-fi, internet, network, password",
    );
    insK.run(
      "faq",
      "Team size",
      "Teams are 2 to 5 people. You can join a team at the team-matching board in Hall A until 11:00.",
      "team, teams, team size, members, join team",
    );
    insK.run(
      "rule",
      "Submission",
      "Submit your project on the hackathon portal before 17:00. Late submissions are not judged.",
      "submit, submission, deadline, portal, hand in",
    );
    insK.run(
      "rule",
      "Hardware loans",
      "Devices from the hardware lab must be signed out at Room 205 and returned before 19:00.",
      "borrow, loan, device, hardware, return, esp32, mosaico",
    );
    insK.run(
      "facility",
      "Charging",
      "Charging stations are along the left wall of Hall A and in Room 205.",
      "charge, charging, power, socket, plug, battery",
    );
    insK.run(
      "facility",
      "Parking",
      "Visitor parking is in basement B1. Validate your parking ticket at the help desk.",
      "parking, car, park, validate",
    );
    insK.run(
      "faq",
      "Prizes",
      "Prizes are announced at the closing ceremony in Hall A at 19:00.",
      "prize, prizes, win, award, winners",
    );

    const insS = d.prepare(
      "INSERT INTO schedule_item (event_id, title, place, starts_at, ends_at) VALUES (1,?,?,?,?)",
    );
    insS.run("Registration and breakfast", "Main entrance", myt(8, 30), myt(9, 30));
    insS.run("Opening keynote", "Hall A (main stage)", myt(9, 30), myt(10, 0));
    insS.run("Hacking starts", "Hall A (main stage)", myt(10, 0), myt(17, 0));
    insS.run("AI workshop: Agora voice agents", "Room 204 (AI workshop)", myt(11, 0), myt(12, 0));
    insS.run("Lunch", "Food court", myt(12, 30), myt(13, 30));
    insS.run("Hardware clinic", "Room 205 (hardware lab)", myt(14, 0), myt(15, 0));
    insS.run("Submission deadline", "Hackathon portal", myt(17, 0), myt(17, 0));
    insS.run("Judging", "Hall A (main stage)", myt(17, 30), myt(19, 0));
    insS.run("Closing and prizes", "Hall A (main stage)", myt(19, 0), myt(20, 0));

    // Some earlier activity so the dashboard has a shape. These are clearly demo rows.
    const ids = d.prepare("SELECT id FROM attendee ORDER BY id").all() as { id: number }[];
    const insC = d.prepare(
      "INSERT INTO check_in (attendee_id, reception_point_id, method, created_at) VALUES (?,?,?,?)",
    );
    const insI = d.prepare(
      "INSERT INTO interaction (event_id, reception_point_id, kind, text, outcome, created_at) VALUES (1,?,?,?,?,?)",
    );
    const arrivals = [2, 4, 6, 5, 3, 2, 1]; // per 10-minute slot from 08:30
    let n = 0;
    arrivals.forEach((count, slot) => {
      for (let k = 0; k < count; k++) {
        const at = myt(8, 30 + slot * 10 + k * 2);
        const point = n % 3 === 0 ? "level2" : "entrance";
        insC.run(ids[n].id, point, "qr", at);
        insI.run(point, "checkin", "QR check-in", "checked_in", at);
        n++;
      }
    });
    const questions: [string, string][] = [
      ["directions", "Where is the AI workshop?"],
      ["faq", "What's the Wi-Fi password?"],
      ["schedule", "When does lunch start?"],
      ["directions", "Where are the toilets?"],
      ["faq", "How big can a team be?"],
      ["schedule", "What time is judging?"],
      ["directions", "Where is the hardware lab?"],
    ];
    questions.forEach(([kind, text], i) => {
      insI.run(i % 2 ? "level2" : "entrance", kind, text, "answered", myt(9, 5 + i * 6));
    });
  });
  tx();
}
