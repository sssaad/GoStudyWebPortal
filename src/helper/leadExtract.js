// Reads a parent's WhatsApp message and finds the details the Leads Centre needs:
// name, email, phone, area, child's name, year group, curriculum, subjects and
// the enquiry. Same rules as the API's lead_details.php (used by the WhatsApp
// webhook), so a pasted message and an automatic one give the same result.

const REF_RE = /\bGS-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}\b/;

// Area => words that point to it (lower case). Al Ain is checked before Abu Dhabi.
const AREAS = [
  ["Al Ain", ["al ain"]],
  ["Abu Dhabi", ["abu dhabi", "khalifa city", "yas island", "saadiyat", "al reem", "reem island", "mohammed bin zayed", "mbz city", "al raha", "masdar", "musaffah", "al shamkha", "al reef"]],
  ["Dubai", ["dubai", "jlt", "jumeirah", "jvc", "jvt", "mirdif", "al barsha", "business bay", "arabian ranches", "silicon oasis", "motor city", "sports city", "deira", "al quoz", "dubai hills", "damac hills", "al warqa", "international city", "discovery gardens", "town square", "al furjan", "umm suqeim", "al qusais", "karama", "tecom", "the greens", "palm jumeirah"]],
  ["Sharjah", ["sharjah", "al majaz", "muwaileh", "al khan", "aljada", "al taawun", "al qasimia"]],
  ["Ajman", ["ajman"]],
  ["Ras Al Khaimah", ["ras al khaimah", "ras al-khaimah", "rak"]],
  ["Fujairah", ["fujairah"]],
  ["Umm Al Quwain", ["umm al quwain", "umm al-quwain", "uaq"]],
];

const CURRICULA = [
  ["British", /\b(british|uk curriculum|national curriculum|english curriculum)\b/i],
  ["IGCSE", /\bigcse\b/i],
  ["GCSE", /(^|[^a-z])gcse\b/i],
  ["A Level", /\b(a[\s-]?levels?|as[\s-]?levels?)\b/i],
  ["IB", /\b(ib|ibdp|ib dp|ib myp|ib pyp|myp|pyp|international baccalaureate)\b/i],
  ["CBSE", /\bcbse\b/i],
  ["ICSE", /\b(icse|isc)\b/i],
  ["American", /\b(american curriculum|american school|us curriculum|common core|sat)\b/i],
  ["MoE", /\b(moe|ministry of education|ministry curriculum|emsat)\b/i],
];

const SUBJECTS = [
  ["Maths", /\b(maths?|mathematics|algebra|geometry|calculus|further maths)\b/i],
  ["English", /\b(english language|english literature|english|phonics|reading|writing|grammar)\b/i],
  ["Physics", /\bphysics\b/i],
  ["Chemistry", /\bchemistry\b/i],
  ["Biology", /\bbiology\b/i],
  ["Science", /\b(science|sciences)\b/i],
  ["Arabic", /\barabic\b/i],
  ["French", /\bfrench\b/i],
  ["Spanish", /\bspanish\b/i],
  ["German", /\bgerman\b/i],
  ["Urdu", /\burdu\b/i],
  ["Hindi", /\bhindi\b/i],
  ["Islamic Studies", /\bislamic\b/i],
  ["Computer Science", /\b(computer science|computing|coding|programming|ict)\b/i],
  ["Economics", /\beconomics\b/i],
  ["Business", /\bbusiness( studies)?\b/i],
  ["Accounting", /\b(accounting|accounts)\b/i],
  ["History", /\bhistory\b/i],
  ["Geography", /\bgeography\b/i],
  ["Psychology", /\bpsychology\b/i],
  ["IELTS", /\bielts\b/i],
];

const NAME_STOP = new Set(["and", "from", "in", "at", "here", "mother", "father", "mom", "mum", "dad", "parent", "looking", "interested", "i", "we", "my", "the", "an", "for", "with", "is", "am", "are", "living", "based", "calling", "writing", "messaging", "contacting", "searching", "inquiring", "enquiring"]);

export const NOTE_MARK = "WhatsApp details:";

function cleanText(v, max = 60) {
  let s = String(v ?? "").normalize("NFKC");
  s = s.replace(/[^\p{L}\p{N} .,:/()&_-]/gu, "").replace(/\s+/gu, " ").trim();
  s = s.replace(/^[=+\-@\s]+/u, "");
  return s.slice(0, max).trim();
}

function cleanEmail(v) {
  const s = String(v ?? "").trim();
  if (!s || s.length > 254 || /^[=+\-@]/.test(s)) return "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : "";
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

function lineValue(text, labels) {
  const m = new RegExp(`^[ \\t]*(?:${labels})[ \\t]*[:\\-–][ \\t]*(\\S[^\\n]*)$`, "imu").exec(text);
  return m ? m[1].trim() : "";
}

function tidyName(v) {
  const words = String(v || "").replace(/[^\p{L}\s'’.-]/gu, " ").trim().split(/\s+/u);
  const out = [];
  for (const w of words) {
    if (!w) continue;
    if (NAME_STOP.has(w.replace(/\.+$/, "").toLowerCase())) break;
    out.push(w);
    // "Omar. English curriculum": a full stop after a word (not an initial) ends the name.
    if (w.endsWith(".") && w.length > 2) break;
    if (out.length === 4) break;
  }
  let name = out.join(" ").replace(/^[ .\-'’]+|[ .\-'’]+$/g, "");
  if (!name || !/\p{L}/u.test(name)) return "";
  if (name === name.toLowerCase()) name = name.replace(/(^|\s)(\p{L})/gu, (m, sp, ch) => sp + ch.toUpperCase());
  return cleanText(name, 60);
}

function findArea(value) {
  const low = ` ${String(value).toLowerCase()} `;
  for (const [area, words] of AREAS) {
    for (const w of words) {
      if (new RegExp(`(^|[^\\p{L}])${escapeRe(w)}(?![\\p{L}])`, "u").test(low)) return area;
    }
  }
  return "";
}

function uaePhone(text) {
  const m = /(?:^|[^\d])(?:\+|00)?(?:971[\s-]?|0)(5\d)[\s-]?(\d{3})[\s-]?(\d{4})(?!\d)/.exec(text);
  return m ? `+971${m[1]}${m[2]}${m[3]}` : "";
}

export function extractLeadDetails(rawText, profileName = "", fromPhone = "") {
  const text = String(rawText || "").replace(/\r/g, "").slice(0, 4000);
  const d = {
    client_name: "", client_email: "", client_phone: "", child_name: "",
    year_group: "", stage: "", area: "", curriculum: "", subjects: "",
    enquiry: "", ref: "", source: "",
  };

  const ref = REF_RE.exec(text);
  if (ref) d.ref = ref[0];
  const src = /Found GoStudy via:\s*([^·)\n]+)/u.exec(text);
  if (src) d.source = cleanText(src[1].trim(), 40);
  const body = text.replace(/\(?\s*Found GoStudy via:[^)\n]*\)?/gu, "");

  let name = lineValue(body, "(?:my |parent'?s? |parent |full |your )?(?:full )?name");
  if (!name) {
    const m = /\bmy name(?: is|'s)\s+([\p{L}][\p{L}'’.-]*(?:\s+[\p{L}][\p{L}'’.-]*){0,4})/iu.exec(body);
    if (m) name = m[1];
  }
  if (!name) {
    const m = /\b(?:[Tt]his is|[Ii] am|[Ii]'m|[Ii]m)\s+(\p{Lu}[\p{L}'’.-]*(?:\s+\p{Lu}[\p{L}'’.-]*){0,3})/u.exec(body);
    if (m) name = m[1];
  }
  d.client_name = tidyName(name);
  if (!d.client_name && profileName && /\p{L}/u.test(profileName)) d.client_name = tidyName(profileName);

  const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(body);
  if (email) d.client_email = cleanEmail(email[0]);
  const fromDigits = String(fromPhone || "").replace(/\D/g, "");
  d.client_phone = fromDigits.length >= 8 && fromDigits.length <= 15 ? `+${fromDigits}` : uaePhone(body);

  const areaLine = lineValue(body, "(?:area|location|living|living in|live in|city|emirate|address|based in)");
  if (areaLine) {
    const emirate = findArea(areaLine);
    const place = cleanText(areaLine, 40);
    d.area = emirate && place.toLowerCase() !== emirate.toLowerCase() ? `${place} (${emirate})` : emirate || place;
  } else {
    d.area = findArea(body);
  }

  let child = lineValue(body, "(?:child'?s?|kid'?s?|student'?s?|son'?s?|daughter'?s?)[ \\t]*(?:full[ \\t]*)?name");
  if (!child) {
    const m = /\b[Mm]y (?:son|daughter|child|kid|boy|girl)(?:'s name is| is called| named|,)?\s+(\p{Lu}[\p{L}'’-]+)/u.exec(body);
    if (m) child = m[1];
  }
  if (!child) {
    const m = /\bmy (?:son|daughter|child|kid)'s name is\s+([\p{L}][\p{L}'’-]+)/iu.exec(body);
    if (m) child = m[1];
  }
  d.child_name = tidyName(child);

  let m = /\b(?:year|yr)[\s-]*(1[0-3]|[1-9])(?!\d)/i.exec(body);
  if (m) {
    d.year_group = `year_${m[1]}`;
    d.stage = `Year ${m[1]}`;
  } else if ((m = /\b(kg[\s-]?[12]|fs[\s-]?[12]|foundation stage|reception|nursery|early years)\b/i.exec(body))) {
    d.year_group = "early_years";
    d.stage = /^(kg|fs)/i.test(m[1]) ? m[1].replace(/[\s-]/g, "").toUpperCase() : m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
  } else if ((m = /\b(grade|gr|class)[\s-]*(1[0-2]|[1-9])(?!\d)/i.exec(body))) {
    d.stage = `${m[1].toLowerCase() === "class" ? "Class" : "Grade"} ${m[2]}`;
  }

  let found = CURRICULA.filter(([, re]) => re.test(body)).map(([label]) => label);
  if (found.includes("IGCSE")) found = found.filter((x) => x !== "GCSE");
  d.curriculum = found.join(", ");

  let subjects = SUBJECTS.filter(([, re]) => re.test(body)).map(([label]) => label);
  if (subjects.some((s) => ["Physics", "Chemistry", "Biology"].includes(s))) subjects = subjects.filter((s) => s !== "Science");
  if (subjects.includes("English") && !/\benglish\b/i.test(body.replace(/english curriculum/gi, "")) && !/\b(phonics|reading|writing|grammar)\b/i.test(body)) {
    subjects = subjects.filter((s) => s !== "English");
  }
  d.subjects = subjects.join(", ");

  // Template lines ("My name: ...") are already in their own fields.
  const enq = body.replace(/^[ \t]*(?:my name|name|area|email|child's year and subject|phone)[ \t]*:[^\n]*$/gimu, "").replace(/\s+/gu, " ").trim();
  d.enquiry = enq.slice(0, 300);
  return d;
}

export function detailsNote(d) {
  const parts = [];
  if (d.area) parts.push(`Area: ${d.area}`);
  if (d.stage) parts.push(`Year/grade: ${d.stage}`);
  if (d.curriculum) parts.push(`Curriculum: ${d.curriculum}`);
  if (d.subjects) parts.push(`Subjects: ${d.subjects}`);
  if (d.enquiry) parts.push(`Message: "${d.enquiry}"`);
  return parts.length ? `${NOTE_MARK} ${parts.join(" · ")}` : "";
}

// Fills only the empty fields of the lead form and adds the details to Notes.
// Returns { form, filled } where filled lists what changed.
export function applyLeadDetails(form, d) {
  const next = { ...form };
  const filled = [];
  const labels = { client_name: "name", client_email: "email", client_phone: "phone", child_name: "child's name", year_group: "year group" };
  for (const key of Object.keys(labels)) {
    if (d[key] && !String(next[key] || "").trim()) {
      next[key] = d[key];
      filled.push(labels[key]);
    }
  }
  const note = detailsNote(d);
  const notes = String(next.notes || "");
  if (note && !notes.includes(note)) {
    next.notes = notes.trim() ? `${notes.trim()}\n${note}` : note;
    filled.push("notes");
  }
  return { form: next, filled };
}
