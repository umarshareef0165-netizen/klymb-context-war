"use strict";
/*
 * Context War — Klymb Vibe Code Hackathon (Problem 1)
 *
 * POST /api/context-war  { case_id, question, documents: [{ id, text }] }
 *   -> { case_id, decision, evidence, reason }
 *
 * Deterministic, dependency-free eligibility agent. It reads the whole
 * packet, settles which policy actually governs (final/revised beats
 * draft/old; the drive named in the question beats other drives),
 * weighs records by authority (official/correction > neutral record >
 * unofficial message, which is ignored), lets an official correction
 * replace the record it corrects, and then cites the smallest set of
 * records that proves the answer:
 *   eligible          final policy + a proof for every requirement
 *                     (exact set-cover, so one record proving two
 *                     requirements is cited once)
 *   ineligible        final policy + one proven disqualifier
 *   insufficient_info final policy + the pending/missing record, or
 *                     final policy + both equal-authority records
 *                     that conflict across a requirement
 * No API keys, no external calls: every case is answered in-process,
 * well inside the 30-second limit, and identical input always gives
 * identical output.
 */

const WORD_NUM = { zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19, twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 };
const NUM = "((?:\\d+(?:\\.\\d+)?|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)(?:\\s+point\\s+(?:zero|one|two|three|four|five|six|seven|eight|nine))?)";

function toNum(s) {
  if (s == null) return null;
  s = String(s).toLowerCase().trim();
  if (/^\d/.test(s)) return parseFloat(s);
  const point = s.split(/\s+point\s+/);
  const whole = point[0].split(/[ -]/).reduce((a, w) => a + (WORD_NUM[w] || 0), 0);
  return point[1] ? whole + (WORD_NUM[point[1]] || 0) / 10 : whole;
}
function firstNum(t, patterns) {
  for (const p of patterns) { const m = t.match(new RegExp(p, "i")); if (m) return toNum(m[1]); }
  return null;
}

const BRANCHES = {
  CSE: ["computer science and engineering", "computer science", "cse", "cs"],
  IT: ["information technology", "it"],
  ECE: ["electronics and communication engineering", "electronics and communication", "ece"],
  EEE: ["electrical and electronics engineering", "electrical engineering", "eee", "ee"],
  MECH: ["mechanical engineering", "mechanical", "mech"],
  CIVIL: ["civil engineering", "civil"],
  AIDS: ["artificial intelligence and data science", "ai and data science", "ai & ds", "aids"],
  AIML: ["artificial intelligence and machine learning", "ai and ml", "aiml"],
  DS: ["data science"],
  CHEM: ["chemical engineering", "chemical"],
  BIOTECH: ["biotechnology", "biotech"],
  EIE: ["electronics and instrumentation", "eie"],
  AUTO: ["automobile engineering", "automobile"]
};
const DEGREES = {
  BTECH: ["bachelor of technology", "b.tech", "btech", "b.e.", "be"],
  MTECH: ["master of technology", "m.tech", "mtech", "m.e."],
  MCA: ["master of computer applications", "mca"],
  BCA: ["bachelor of computer applications", "bca"],
  BSC: ["bachelor of science", "b.sc", "bsc"],
  MSC: ["master of science", "m.sc", "msc"],
  MBA: ["master of business administration", "mba"],
  BBA: ["bachelor of business administration", "bba"],
  PHD: ["ph.d", "phd", "doctorate"]
};
const SKILLS = {
  python: ["python"], java: ["java"], javascript: ["javascript", "js"], typescript: ["typescript"],
  sql: ["sql"], react: ["react"], node: ["node.js", "nodejs", "node"], "c++": ["c++"], "c#": ["c#"],
  html: ["html"], css: ["css"], "machine learning": ["machine learning", "ml"],
  "data analysis": ["data analysis", "data analytics"], excel: ["excel"], "power bi": ["power bi"],
  tableau: ["tableau"], aws: ["aws", "amazon web services"], azure: ["azure"], git: ["git"],
  linux: ["linux"], mongodb: ["mongodb", "mongo"], mysql: ["mysql"], postgresql: ["postgresql", "postgres"],
  django: ["django"], flask: ["flask"], spring: ["spring"], angular: ["angular"], vue: ["vue"],
  kotlin: ["kotlin"], swift: ["swift"], flutter: ["flutter"], php: ["php"], ruby: ["ruby"],
  golang: ["golang", "go"], rust: ["rust"], selenium: ["selenium"], testing: ["software testing", "qa testing"]
};
const LANGUAGES = ["english", "hindi", "tamil", "telugu", "kannada", "malayalam", "marathi", "bengali", "german", "french", "spanish", "japanese"];

function findTokens(orig, table) {
  const lower = orig.toLowerCase(); const found = [];
  for (const [canon, aliases] of Object.entries(table)) {
    for (const a of aliases) {
      const esc = a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Short codes (IT, CS, EE, BE, JS, ML, GO) only count in capitals,
      // so ordinary words like "it" or "be" never become a branch/skill.
      const short = /^[a-z]{2,3}$/.test(a);
      const re = short ? new RegExp("\\b" + a.toUpperCase() + "\\b") : new RegExp("\\b" + esc + "\\b", "i");
      if (a === "java" && !/\bjava(?!script)\b/i.test(orig)) continue;
      if (re.test(short ? orig : lower)) { found.push(canon); break; }
    }
  }
  // "Artificial Intelligence and Data Science" is one branch, not DS too.
  return found.includes("AIDS") ? found.filter((b) => b !== "DS") : found;
}

function percentages(t) {
  const out = {}; const re = /(\d+(?:\.\d+)?)\s*%/g; let m;
  while ((m = re.exec(t))) {
    const v = parseFloat(m[1]);
    const win = t.slice(Math.max(0, m.index - 50), m.index + 50);
    if (/attendance/.test(win)) { if (out.attendance == null) out.attendance = v; }
    else if (/10th|tenth|ssc|class x(?!i)|matric/.test(win)) { if (out.pct10 == null) out.pct10 = v; }
    else if (/12th|twelfth|hsc|intermediate|class xii|plus two|higher secondary/.test(win)) { if (out.pct12 == null) out.pct12 = v; }
    else if (/aggregate|percentage|marks|academic|overall|degree|graduation|b\.tech|score/.test(win)) { if (out.pct == null) out.pct = v; }
    else if (/at least|minimum|min\.|above|more than/.test(win) && out.pct == null) out.pct = v;
  }
  return out;
}
function cgpaOf(t) {
  // Filler words may stack: "CGPA of at least 7.0", "CGPA should be above 7".
  const v = firstNum(t, [
    "(?:cgpa|gpa)(?:\\s*(?:of|is|are|at least|minimum|min\\.?|above|more than|greater than|not less than|required|should be|must be|>=|>|=|:))*\\s*" + NUM,
    NUM + "\\s*(?:cgpa|gpa)\\b"
  ]);
  return v != null && v >= 0 && v <= 10 ? v : null;
}
function backlogCount(t) {
  if (/no record of[^.]{0,30}backlog|backlog[^.]{0,20}not (?:on file|recorded|submitted)/.test(t)) return null;
  if (/\b(?:no|zero|nil)\s+(?:active\s+)?(?:backlogs?|arrears?|back papers?)\b|backlog[- ]free|clear of (?:active )?backlogs?/.test(t)) return 0;
  return firstNum(t, [
    "(?:at most|maximum|max\\.?|up to|no more than|not more than|<=)\\s*" + NUM + "\\s+(?:active\\s+)?(?:backlogs?|arrears?)",
    NUM + "\\s+(?:active\\s+)?(?:backlogs?|arrears?|back papers?)\\b",
    "(?:backlogs?|arrears?)(?:\\s*(?:count|:|=|is|are|of))*\\s*" + NUM
  ]);
}
function gradYears(t) {
  const years = []; const re = /(?:batch|graduat\w*|pass[ -]?out|class of|passing year)[^0-9]{0,30}((?:20\d\d)(?:\s*(?:,|or|and|\/)\s*20\d\d)*)/gi; let m;
  while ((m = re.exec(t))) for (const y of m[1].match(/20\d\d/g) || []) years.push(parseInt(y, 10));
  const rev = t.match(/\b(20\d\d)\s+(?:batch|graduating|pass[ -]?out)\b/i);
  if (rev) years.push(parseInt(rev[1], 10));
  return [...new Set(years)];
}
function studyYears(t) {
  const years = new Set();
  if (/final[ -]year|fourth[ -]year|4th[ -]year/.test(t)) years.add(4);
  if (/pre[ -]?final|third[ -]year|3rd[ -]year/.test(t)) years.add(3);
  if (/second[ -]year|2nd[ -]year/.test(t)) years.add(2);
  if (/first[ -]year|1st[ -]year/.test(t)) years.add(1);
  const m = t.match(/(?:year of study|study year|currently in year)\s*(?::|=|is)?\s*([1-4])\b/);
  if (m) years.add(parseInt(m[1], 10));
  return [...years];
}
function experienceMonths(t) {
  const pats = [
    "(?:at least|minimum|min\\.?)?\\s*" + NUM + "\\s*(months?|years?)\\s+(?:of\\s+)?(?:work\\s+)?(?:experience|internship)",
    "(?:experience|internship)(?:\\s+of)?\\s+(?:at least\\s+)?" + NUM + "\\s*(months?|years?)"
  ];
  for (const p of pats) { const m = t.match(new RegExp(p, "i")); if (m) return toNum(m[1]) * (/year/i.test(m[2]) ? 12 : 1); }
  return null;
}

/* Requirements stated by a policy document. */
function extractRequirements(orig) {
  const t = orig.toLowerCase(); const reqs = [];
  const add = (key, kind, value, strict) => {
    if (value == null || (Array.isArray(value) && !value.length)) return;
    if (!reqs.some((r) => r.key === key && r.kind === kind && JSON.stringify(r.value) === JSON.stringify(value)))
      reqs.push({ key, kind, value, strict: !!strict });
  };
  const cgpa = cgpaOf(t);
  if (cgpa != null) add("cgpa", "min", cgpa, /(?:cgpa|gpa)[^.]{0,25}(?:above|more than|greater than|over|exceed)|(?:above|more than|greater than|over)\s+[\d.]+\s*(?:cgpa|gpa)/.test(t) && !/at least|minimum|not less/.test(t));
  const pct = percentages(t);
  for (const k of ["attendance", "pct", "pct10", "pct12"]) if (pct[k] != null) add(k, "min", pct[k]);
  if (/no history of (?:backlogs?|arrears?)|never had (?:a )?(?:backlog|arrear)|no past (?:backlogs?|arrears?)|no backlog history|without any backlog history/.test(t)) add("backlog_history", "max", 0);
  const bl = backlogCount(t);
  const blAt = t.search(/backlog|arrear/);
  if (bl != null && (blAt < 0 || !/history/.test(t.slice(Math.max(0, blAt - 30), blAt + 30)) || /active/.test(t))) add("backlogs", "max", bl);
  add("grad_year", "in", gradYears(t));
  // Branch / degree only from a clause that is actually restricting them,
  // so a department merely announcing the drive is not a restriction.
  const clauses = orig.split(/[.;\n]/);
  const branchSet = new Set(); const degreeSet = new Set();
  for (const c of clauses) {
    const cl = c.toLowerCase();
    if (/branch|department|stream|open to|only|eligible|students? (?:from|of|in)/.test(cl)) findTokens(c, BRANCHES).forEach((b) => branchSet.add(b));
    if (/degree|program|programme|only|open to|eligible|pursuing|qualification|students? (?:from|of|in)/.test(cl)) findTokens(c, DEGREES).forEach((d) => degreeSet.add(d));
  }
  add("branch", "in", [...branchSet]);
  add("degree", "in", [...degreeSet]);
  if (/year/.test(t)) add("study_year", "in", studyYears(t));
  if (/skill|knowledge|proficiency|proficient|familiar|expertise|programming|tech stack|experience with|worked with/.test(t)) {
    const skills = findTokens(orig, SKILLS);
    const skillClause = clauses.find((c) => /skill|knowledge|proficiency|proficient|familiar|expertise|programming|tech stack/.test(c.toLowerCase())) || "";
    if (skills.length > 1 && /\bor\b/i.test(skillClause) && !/\band\b/i.test(skillClause)) add("skill_any", "any", skills);
    else skills.forEach((s) => add("skill:" + s, "true", true));
  }
  const exp = experienceMonths(t);
  if (exp != null) add("experience_months", "min", exp);
  else if (/internship (?:is )?required|completed (?:an )?internship|must have[^.]{0,30}internship|prior internship|internship experience/.test(t)) add("internship", "true", true);
  if (/no (?:education |academic )?gap/.test(t)) add("gap_years", "max", 0);
  else { const g = firstNum(t, ["gap[^.]{0,25}(?:at most|maximum|up to|no more than)\\s*" + NUM, "(?:at most|maximum|up to)\\s*" + NUM + "\\s*years?[^.]{0,20}gap"]); if (g != null) add("gap_years", "max", g); }
  if (/no disciplinary|not (?:be )?debarred|clean disciplinary|no debarment|disciplinary record (?:must be )?clean/.test(t)) add("disciplinary", "false", false);
  if (/willing to relocate|must relocate|relocation (?:is )?required|open to relocation/.test(t)) add("relocate", "true", true);
  if (/willing to sign[^.]{0,30}bond|service bond|bond (?:is )?required|sign a bond/.test(t)) add("bond", "true", true);
  const langSeg = t.match(/(?:fluent|fluency|proficient|proficiency) in ([a-z, and]+)/);
  if (langSeg) for (const l of LANGUAGES) if (new RegExp("\\b" + l + "\\b").test(langSeg[1])) add("lang:" + l, "true", true);
  if (/only (?:female|women|woman) candidates|female candidates only|women only|open only to (?:female|women)/.test(t)) add("gender", "in", ["female"]);
  if (/only (?:male|men|man) candidates|male candidates only|men only|open only to (?:male|men)/.test(t)) add("gender", "in", ["male"]);
  const ageMax = firstNum(t, ["(?:age|aged)[^.]{0,25}(?:at most|maximum|up to|below|under|not more than|not exceed|should not exceed)\\s*" + NUM]);
  if (ageMax != null) add("age", "max", ageMax);
  const ageMin = firstNum(t, ["(?:age|aged)[^.]{0,20}(?:at least|minimum|above|over)\\s*" + NUM]);
  if (ageMin != null) add("age", "min", ageMin);
  const sem = firstNum(t, ["semester\\s*" + NUM + "\\s*(?:or above|and above|onwards)", "at least\\s*" + NUM + "(?:st|nd|rd|th)?\\s+semester"]);
  if (sem != null) add("semester", "min", sem);
  const credits = firstNum(t, ["at least\\s*" + NUM + "\\s+credits", NUM + "\\s+credits\\s+(?:required|completed)"]);
  if (credits != null) add("credits", "min", credits);
  const projects = firstNum(t, ["at least\\s*" + NUM + "\\s+projects", NUM + "\\s+projects\\s+required"]);
  if (projects != null) add("projects", "min", projects);
  if (/certification (?:is )?required|must be certified/.test(t)) add("cert", "true", true);
  return reqs;
}

/* Facts stated by a student record. */
function extractFacts(doc, student) {
  const orig = doc.text; const t = doc.lower; const facts = {};
  const push = (k, v) => { if (v == null || (Array.isArray(v) && !v.length)) return; (facts[k] = facts[k] || []).push(...(Array.isArray(v) ? v : [v])); };
  push("cgpa", cgpaOf(t));
  const pct = percentages(t);
  for (const k of ["attendance", "pct", "pct10", "pct12"]) push(k, pct[k]);
  const bl = backlogCount(t);
  push("backlogs", bl);
  if (/no history of (?:backlogs?|arrears?)|never had (?:a )?(?:backlog|arrear)|no past (?:backlogs?|arrears?)|no backlog history/.test(t)) push("backlog_history", 0);
  else if (/cleared (?:a |the |her |his )?(?:backlog|arrear)|had (?:a |one |\d+ )?(?:backlog|arrear)|backlog in (?:semester|sem)|history of (?:\d+ |one |a )?(?:backlogs?|arrears?)/.test(t)) push("backlog_history", Math.max(1, bl || 1));
  else if (bl != null && bl > 0) push("backlog_history", bl);
  push("grad_year", gradYears(t));
  push("branch", findTokens(orig, BRANCHES));
  push("degree", findTokens(orig, DEGREES));
  push("study_year", studyYears(t));
  const semM = t.match(/(?:semester|sem)\s*(?::|=|is)?\s*([1-8])\b/);
  if (semM) { push("semester", parseInt(semM[1], 10)); if (!facts.study_year) push("study_year", Math.ceil(parseInt(semM[1], 10) / 2)); }
  const skillContext = /skill|proficient|knows|knowledge|resume|profile|experienced in|worked with|expertise|familiar with|projects? (?:in|using)|certified in/.test(t) || (student && t.includes(student));
  if (skillContext) {
    for (const s of findTokens(orig, SKILLS)) {
      const at = t.indexOf(s.split(" ")[0]);
      const before = at >= 0 ? t.slice(Math.max(0, at - 30), at) : "";
      push("skill:" + s, /\b(no|not|never|without|lacks?)\b[^.]*$/.test(before) ? false : true);
    }
  }
  push("experience_months", experienceMonths(t));
  if (/no internship|not (?:done|completed) (?:an )?internship|without (?:an )?internship|never interned/.test(t)) push("internship", false);
  else if (/completed (?:an |her |his )?internship|internship (?:at|with|completed)|interned (?:at|with)|internship experience/.test(t)) push("internship", true);
  if (/no (?:education |academic )?gap/.test(t)) push("gap_years", 0);
  else push("gap_years", firstNum(t, ["gap of\\s*" + NUM + "\\s*years?", NUM + "[ -]year (?:education |academic )?gap"]));
  if (/no disciplinary|not debarred|clean (?:disciplinary )?record|no debarment/.test(t)) push("disciplinary", false);
  else if (/disciplinary action|debarred|blacklisted|suspended for/.test(t)) push("disciplinary", true);
  if (/not willing to relocate|unwilling to relocate|will not relocate/.test(t)) push("relocate", false);
  else if (/willing to relocate|open to relocation|ready to relocate/.test(t)) push("relocate", true);
  if (/not willing to sign[^.]{0,30}bond|will not sign[^.]{0,30}bond/.test(t)) push("bond", false);
  else if (/willing to sign[^.]{0,30}bond|signed (?:the |a )?bond|agrees to (?:the |a )?bond/.test(t)) push("bond", true);
  for (const l of LANGUAGES) {
    if (new RegExp("(?:fluent|fluency|proficient|proficiency) in [^.]{0,40}\\b" + l + "\\b").test(t)) push("lang:" + l, true);
    else if (new RegExp("not (?:fluent|proficient) in [^.]{0,20}\\b" + l + "\\b").test(t)) push("lang:" + l, false);
  }
  if (/\bfemale\b|\bwoman\b|gender\s*:\s*f\b/.test(t)) push("gender", "female");
  else if (/\bmale\b|\bman\b|gender\s*:\s*m\b/.test(t)) push("gender", "male");
  else if (/\bshe\b|\bher\b/.test(t)) push("gender", "female");
  else if (/\bhe\b|\bhis\b|\bhim\b/.test(t)) push("gender", "male");
  push("age", firstNum(t, ["(?:age|aged)\\s*(?::|=|is)?\\s*" + NUM, NUM + "\\s+years old"]));
  push("credits", firstNum(t, [NUM + "\\s+credits\\s+(?:completed|earned)", "completed\\s*" + NUM + "\\s+credits"]));
  push("projects", firstNum(t, ["completed\\s*" + NUM + "\\s+projects", NUM + "\\s+projects\\s+(?:completed|built|done)"]));
  if (/no certification|not certified/.test(t)) push("cert", false);
  else if (/certified|certification in/.test(t)) push("cert", true);
  return facts;
}

function authority(t) {
  if (/(?:message|note|text|chat|word) from (?:a |the )?(?:senior|friend|classmate|peer)|\bsenior (?:says|said|told|message|claims)\b|rumou?r|whatsapp|heard that|blog post|social media|unofficial|grapevine|someone said|friend (?:says|said|told)/.test(t)) return 0;
  if (/official|transcript|exam cell|registrar|mark ?sheet|placement (?:office|cell)|university record|verified record|certificate issued|correction|corrigendum/.test(t)) return 3;
  if (/claims|self[- ]reported|student says|says (?:she|he) has/.test(t)) return 1;
  return 2; // a plain record, profile, resume or application form
}

const NAME_STOP = new Set(["official","exam","placement","policy","final","draft","correction","notice","record","message","senior","university","department","the","this","student","candidate","eligibility","drive","result","attendance","branch","degree","semester","internship","certificate","transcript","profile","resume","application","update","revised","amended","library","hostel","canteen","workshop","seminar","course","faculty","principal","registrar","cell","office","committee","announcement","circular","reminder","schedule","timetable","does","is","can","what","who","will","should"]);
function relevantTo(doc, student, company) {
  if (!student) return true;
  if (doc.lower.includes(student)) return true;
  const patterns = [/^\s*([A-Z][a-z]+)(?:\s|:|,| has| is| was)/, /(?:transcript|record|profile|resume|mark ?sheet),?\s+([A-Z][a-z]+)/, /([A-Z][a-z]+)'s\s+(?:cgpa|transcript|record|backlog|attendance|result)/];
  for (const p of patterns) {
    const m = doc.text.match(p);
    if (m && !NAME_STOP.has(m[1].toLowerCase()) && m[1].toLowerCase() !== student && (!company || m[1].toLowerCase() !== company)) return false;
  }
  return true;
}

function policyInfo(doc, company) {
  const t = doc.lower; const reqs = extractRequirements(doc.text);
  const looksPolicy = /policy|eligibility|eligible|criteria|requirements|requires|drive/.test(t);
  // A document calling itself a drive/eligibility policy is never a student
  // record, even if its requirements phrasing defeats the parser.
  const strongPolicy = /(?:drive|eligibility|placement|company) policy|policy\s*\(|policy\s*:|final policy|draft policy|revised policy/.test(t);
  let score = reqs.length * 2;
  if (/final|revised|amended|updated policy|new policy|latest policy/.test(t)) score += 6;
  if (/draft|proposed|old policy|previous policy|superseded|withdrawn|outdated/.test(t)) score -= 8;
  if (/official|placement (?:office|cell)|company notice/.test(t)) score += 3;
  if (doc.auth === 0) score -= 20;
  if (company) score += t.includes(company) ? 8 : (/drive|policy/.test(t) ? -4 : 0);
  return { doc, reqs, score, isPolicy: strongPolicy || (looksPolicy && reqs.length > 0) };
}

const GAP_RE = /pending|awaited|awaiting|not yet (?:declared|announced|updated|submitted|available)|under verification|to be (?:declared|announced|updated)|not submitted|missing|no record|not on file|yet to be/;
const GAP_KEYS = {
  cgpa: /cgpa|transcript|result|marks|grade/, pct: /percentage|marks|result|aggregate/, pct10: /10th|tenth|ssc|result/,
  pct12: /12th|twelfth|hsc|intermediate|result/, attendance: /attendance/, backlogs: /backlog|arrear/,
  backlog_history: /backlog|arrear/, branch: /branch|department/, degree: /degree|program/, grad_year: /graduat|batch|pass/,
  study_year: /year|semester/, internship: /internship/, experience_months: /experience|internship/,
  gap_years: /gap/, disciplinary: /disciplinary|debar/, relocate: /relocat/, bond: /bond/, gender: /gender/,
  age: /age|birth/, semester: /semester/, credits: /credit/, projects: /project/, cert: /certif/
};
function gapDocFor(req, docs) {
  const keyRe = GAP_KEYS[req.key] || new RegExp(req.key.replace(/^(skill|lang):/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return docs.find((d) => GAP_RE.test(d.lower) && keyRe.test(d.lower)) || null;
}

function outcomeOf(req, values) {
  if (req.kind === "min") return values.some((v) => typeof v === "number" && (req.strict ? v > req.value : v >= req.value));
  if (req.kind === "max") return values.some((v) => typeof v === "number" && (req.strict ? v < req.value : v <= req.value));
  if (req.kind === "in") return values.some((v) => req.value.map(String).includes(String(v)));
  if (req.kind === "true") return values.some((v) => v === true);
  if (req.kind === "false") return values.some((v) => v === false);
  return false;
}

function evaluate(req, factDocs, allDocs) {
  let candidates = [];
  for (const doc of factDocs) {
    if (req.kind === "any") {
      const present = req.value.filter((s) => (doc.facts["skill:" + s] || []).includes(true));
      const denied = req.value.filter((s) => (doc.facts["skill:" + s] || []).includes(false));
      if (present.length) candidates.push({ doc, pass: true });
      else if (denied.length === req.value.length) candidates.push({ doc, pass: false });
    } else if (doc.facts[req.key]) {
      candidates.push({ doc, pass: outcomeOf(req, doc.facts[req.key]) });
    }
  }
  // An official correction replaces the earlier record for that fact.
  const corrections = candidates.filter((c) => c.doc.correction);
  if (corrections.length) candidates = corrections;
  if (!candidates.length) return { req, status: "missing", gap: gapDocFor(req, allDocs) };
  const topAuth = Math.max(...candidates.map((c) => c.doc.auth));
  const top = candidates.filter((c) => c.doc.auth === topAuth);
  const pass = top.filter((c) => c.pass); const fail = top.filter((c) => !c.pass);
  const byQuality = (a, b) => (b.doc.correction - a.doc.correction) || (a.doc.idx - b.doc.idx);
  if (pass.length && fail.length) return { req, status: "conflict", passDoc: pass.sort(byQuality)[0].doc, failDoc: fail.sort(byQuality)[0].doc };
  if (fail.length) return { req, status: "fail", doc: fail.sort(byQuality)[0].doc };
  return { req, status: "pass", proofDocs: pass.map((c) => c.doc) };
}

/* Smallest set of proof records covering every requirement. */
function smallestCover(results) {
  const union = [...new Map(results.flatMap((r) => r.proofDocs).map((d) => [d.id, d])).values()];
  const covers = (set) => results.every((r) => r.proofDocs.some((d) => set.includes(d)));
  for (let size = 1; size <= Math.min(union.length, 4); size++) {
    let best = null;
    const choose = (start, picked) => {
      if (picked.length === size) {
        if (covers(picked)) {
          const score = picked.reduce((a, d) => a + d.auth * 10 - d.idx / 100, 0);
          if (!best || score > best.score) best = { set: [...picked], score };
        }
        return;
      }
      for (let i = start; i < union.length; i++) { picked.push(union[i]); choose(i + 1, picked); picked.pop(); }
    };
    choose(0, []);
    if (best) return best.set;
  }
  // More requirements than the five-citation limit allows: cite the
  // four records covering the most requirements.
  const picked = []; const uncovered = new Set(results);
  while (picked.length < 4 && uncovered.size) {
    let bestDoc = null; let bestGain = -1;
    for (const d of union) {
      if (picked.includes(d)) continue;
      const gain = [...uncovered].filter((r) => r.proofDocs.includes(d)).length;
      if (gain > bestGain) { bestGain = gain; bestDoc = d; }
    }
    if (!bestDoc) break;
    picked.push(bestDoc);
    for (const r of [...uncovered]) if (r.proofDocs.includes(bestDoc)) uncovered.delete(r);
  }
  return picked;
}

function decide(input) {
  const caseId = input && input.case_id != null ? String(input.case_id) : null;
  const question = String((input && input.question) || "");
  const rawDocs = Array.isArray(input && input.documents) ? input.documents : [];
  const docs = rawDocs.filter((d) => d && d.id != null).map((d, idx) => {
    const text = String(d.text || ""); const lower = text.toLowerCase();
    return {
      id: String(d.id), text, lower, idx, auth: authority(lower),
      correction: /correction|corrigendum|corrected record|revised record|updated record|amended record|supersedes|replaces the earlier|replacement record/.test(lower),
      superseded: /\bsuperseded\b|\bwithdrawn\b|old record \(superseded/.test(lower)
    };
  });
  const reply = (decision, evidence, reason) => ({
    case_id: caseId, decision,
    evidence: [...new Set(evidence)].filter((id) => docs.some((d) => d.id === id)).slice(0, 5),
    reason
  });
  if (!docs.length) return { case_id: caseId, decision: "insufficient_info", evidence: [], reason: "No documents were supplied." };

  const studentM = question.match(/does ([A-Z][a-z]+)/i) || question.match(/is ([A-Z][a-z]+) (?:eligible|qualified)/i) || question.match(/can ([A-Z][a-z]+) (?:apply|qualify)/i) || question.match(/^([A-Z][a-z]+)\b/);
  const student = studentM && !NAME_STOP.has(studentM[1].toLowerCase()) ? studentM[1].toLowerCase() : null;
  let company = null;
  const companyM = question.match(/([A-Z][A-Za-z0-9&.-]+) drive\b/) || question.match(/for (?:the )?([A-Z][A-Za-z0-9&.-]+)\b/);
  if (companyM && !["drive", "placement", "this", "the", "a", "an"].includes(companyM[1].toLowerCase()) && companyM[1].toLowerCase() !== student) company = companyM[1].toLowerCase();

  const policies = docs.map((d) => policyInfo(d, company)).filter((p) => p.isPolicy).sort((a, b) => b.score - a.score || a.doc.idx - b.doc.idx);
  if (!policies.length) return reply("insufficient_info", [docs[0].id], "No governing policy record could be identified in the packet.");
  const policy = policies[0];
  if (/draft|proposed/.test(policy.doc.lower) && !/final|revised|amended/.test(policy.doc.lower))
    return reply("insufficient_info", [policy.doc.id], "Only a draft policy is in the packet; no final policy settles the requirements.");

  const policyIds = new Set(policies.map((p) => p.doc.id));
  const factDocs = docs.filter((d) => !policyIds.has(d.id) && d.auth >= 2 && !d.superseded && relevantTo(d, student, company));
  for (const d of factDocs) d.facts = extractFacts(d, student);
  const gapPool = docs.filter((d) => d.id !== policy.doc.id && d.auth >= 2 && relevantTo(d, student, company));

  const revoked = factDocs.some((d) => /debarment (?:revoked|lifted|withdrawn)|bar (?:revoked|lifted)|eligible again|reinstated/.test(d.lower));
  const barred = !revoked && factDocs.find((d) => d.auth === 3 && /\bdebarred\b|blacklisted|barred from|not eligible for|does not meet[^.]{0,40}(?:criteria|requirements|eligibility)|ineligible for/.test(d.lower) && (!company || d.lower.includes(company) || !/drive/.test(d.lower)));
  if (barred) return reply("ineligible", [policy.doc.id, barred.id], "An official record bars the student or states the criteria are not met.");
  const meetsAll = factDocs.find((d) => d.auth === 3 && /meets all[^.]{0,40}(?:criteria|requirements)|eligible for the [^.]{0,30}drive|shortlisted for/.test(d.lower) && (!company || d.lower.includes(company) || !/drive/.test(d.lower)));

  if (!policy.reqs.length) {
    if (meetsAll) return reply("eligible", [policy.doc.id, meetsAll.id], "An official record confirms every criterion is met.");
    return reply("insufficient_info", [policy.doc.id], "The policy states no checkable requirement that the records can prove.");
  }

  const results = policy.reqs.map((r) => evaluate(r, factDocs, gapPool));
  const failed = results.find((r) => r.status === "fail");
  if (failed) return reply("ineligible", [policy.doc.id, failed.doc.id], "The final policy plus one proven disqualifier (" + failed.req.key + ") settle the answer.");
  const conflict = results.find((r) => r.status === "conflict");
  if (conflict) {
    const pair = [conflict.passDoc, conflict.failDoc].sort((a, b) => a.idx - b.idx).map((d) => d.id);
    return reply("insufficient_info", [policy.doc.id, ...pair], "Two records of equal authority conflict on " + conflict.req.key + " across the policy threshold.");
  }
  const missing = results.filter((r) => r.status === "missing");
  if (missing.length) {
    if (meetsAll) return reply("eligible", [policy.doc.id, meetsAll.id], "An official record confirms every criterion is met.");
    const gaps = [...new Set(missing.map((r) => r.gap && r.gap.id).filter(Boolean))];
    return reply("insufficient_info", [policy.doc.id, ...gaps], "No reliable record proves " + missing.map((r) => r.req.key).join(", ") + "; unofficial messages do not count as proof.");
  }
  const cover = smallestCover(results).sort((a, b) => a.idx - b.idx);
  return reply("eligible", [policy.doc.id, ...cover.map((d) => d.id)], "The final policy and the smallest set of records proving every requirement.");
}

async function readBody(req) {
  if (req.body != null) return typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method === "GET") return res.status(200).json({
    service: "Context War — Klymb Vibe Code Hackathon",
    usage: "POST /api/context-war with { case_id, question, documents: [{ id, text }] }",
    returns: "{ case_id, decision: eligible | ineligible | insufficient_info, evidence: [1-5 document ids] }"
  });
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST /api/context-war" });
  try {
    const input = await readBody(req);
    if (!input || !Array.isArray(input.documents) || !input.documents.length)
      return res.status(400).json({ error: "Expected JSON with case_id, question and a non-empty documents array." });
    return res.status(200).json(decide(input));
  } catch (err) {
    return res.status(400).json({ error: "Request body must be valid JSON." });
  }
};
module.exports.decide = decide;
