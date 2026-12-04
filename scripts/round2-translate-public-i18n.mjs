// ROUND 2 — translate the PUBLIC (anonymous) page keys — pages:coverage,
// pages:notFound, pages:partner — into Amharic / Afaan Oromoo / Tigrigna.
// These surfaces are visible to logged-out visitors where language choice
// matters most. Student-app namespaces fall back to canonical English
// defaults (same partial-coverage pattern the repo already ships).
// node scripts/round2-translate-public-i18n.mjs

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

const am = {
  coverage: {
    nav: { startFree: "ጀምር በነጻ" },
    eyebrow: "እውነተኛ ሽፋን · ምንም ማስገፋት የለም",
    title1: "በትክክል ይመልከቱ",
    title2: "ምን",
    title3: "ውስጥ እንዳለ",
    lede: "እያንዳንዱ ትምህርት። እያንዳንዱ መደብ። እያንዳንዱ የይዘት አይነት። ይህ የቤተ-መጻሕፍታችን እውነተኛ ሁኔታ ነው — የተሞሉ ሕዋሳት ማለት አለን ማለት ነው፣ የተሰወሩ ሕዋሳት ገና እየሰራንባቸው ያሉ ናቸው። የተጎላቢበ ቁጥሮች የለም።",
    stats: { total: "ጠቅላላ ሀብቶች", subjects: "ትምህርቶች", cells: "ሕዋሳት", filled: "የተሞሉ" },
    filters: { label: "ማጣሪያዎች", allStreams: "ሁሉም ዥረቶች", allTypes: "ሁሉም አይነቶች" },
    totals: { byGrade: "በመደብ", byContentType: "በይዘት አይነት", byStream: "በዥረት" },
    premium: {
      title: "አንዳንድ ሀብቶች ፕሪሚየም ናቸው",
      body: "ነጻ ሙከራ ሁሉንም ለመመርመር 14 ንቁ ቀናት ይሰጥዎታል — መለያዎ ይቆያል፣ በማንኛውም ጊዜ ማቋረጥ ይችላሉ።",
      cta: "ነጻ ሙከራ ይጀምሩ",
      secondary: "ቤተ-መጻሕፍቱን ይመልከቱ",
    },
  },
  notFound: {
    eyebrow: "ስህተት 404",
    title: "ገጹ አልተገኘም",
    body: "የሚፈልጉት ገጽ በዚህ ቤተ-መጻሕፍት ውስጥ የለም።",
    homeCta: "ወደ Learnyx Academy ET 🇪🇹 ተመለስ",
    footerNote: "Learnyx Academy ET 🇪🇹 — የፈተና ክፍሩ ድንገተኛ መሆን የለበትም።",
  },
  partner: {
    noPayoutsYet: "ገና ክፍያ አልተከፈለም። የሚከፈል ሂሳብዎ {{min}} ብር ሲደርስ፣ ወደ ተሌብር ሂሳብዎ ይላካል እና እዚህ ይታያል።",
    partnerBadge: "የLearnyx አጋር",
    pausedNotice: "አዳዲስ ሪፈራሎች ጊዜያዊ ቆመዋል። ነገር ግን ያለዎት ገቢ እና የክፍያ ታሪክ ሙሉ በሙሉ ከታች ይታያል — ምንም አልጠፋም።",
    yourLink: "የእርስዎ አገናኝ",
    copied: "ተቀድቷል",
    copy: "ቅዳ",
    visits: "ጎብኚዎች",
    signups: "ምዝገባዎች",
  },
};

const om = {
  coverage: {
    nav: { startFree: "Bilisaa jalqabi" },
    eyebrow: "Haala guutuu dhugaa · guccisuu hin jiru",
    title1: "Sirreeffamaan ilaali",
    title2: "wanta",
    title3: "keessa jiru",
    lede: "Barnoota hunda. Kutaa hunda. Gosa meeshaa hunda. Kun haala dhugaa kuusaa keenyaati — ilkoo guutame kan qabnu jechuudha, ilkoo duwwaan meeshaa barbaachisu kan hin qabneedha. Lakkoofsii guccifame hin jiru.",
    stats: { total: "meeshaalee waliigalaa", subjects: "barnoota", cells: "ilkoota", filled: "kan guutame" },
    filters: { label: "Filannoo", allStreams: "Sanyii hunda", allTypes: "Gosa hunda" },
    totals: { byGrade: "Kutaan", byContentType: "Gosa meeshaan", byStream: "Sanyiin" },
    premium: {
      title: "Meeshaalee tokko tokko premiimiim dha",
      body: "Moolaadni bilisaan guyyaa sochii 14 waan hunda malee siif kenna — anniishaan kee ni jiraata, yeroo baruun dhaabsuu dandeessa.",
      cta: "Moolaada bilisaa jalqabi",
      secondary: "Kuusaa ilaali",
    },
  },
  notFound: {
    eyebrow: "Dogoggora 404",
    title: "Fuula hin argamne",
    body: "Fuula barbaaddu kuusaa kana keessa hin jiru.",
    homeCta: "Gara Learnyx Academy ET 🇪🇹 deebi'i",
    footerNote: "Learnyx Academy ET 🇪🇹 — Kutaan qormaata tasaa ta'uu hin qabu.",
  },
  partner: {
    noPayoutsYet: "Kaffaalaa hin jiru. Baataansii kaffalaa kee {{min}} ETB yoo gahe, gara kaar Diablo keetti ergamaafi asitti mul'ata.",
    partnerBadge: "Hirmaataa Learnyx",
    pausedNotice: "Raafireeloo haaraa yeroo dhaaf badii jira. Garuu faayidaa kee fi seenaa kaffaalaa gadi fuula kana irratti guutummaatti mul'ata — kan badne hin jiru.",
    yourLink: "hidhaa kee",
    copied: "olfamee qabiye",
    copy: "Qabi",
    visits: "Daawwattoota",
    signups: "Galmuu",
  },
};

const ti = {
  coverage: {
    nav: { startFree: "ብጻዕሲ ጀምር" },
    eyebrow: "ኣጽንዕት ሽፍና · ምውሳኽ የለን",
    title1: "ብትኽኲል ርኣይ",
    title2: "እንታይ",
    title3: "ውሽጢ ኣሎ",
    lede: "ኩሉ ትምህርቲ። ኩሉ ማሕበር። ኩሉ ዓይነት ትሕትና። እዚ ኣብ ሕጂ ዘሎ እውነታዊ ኹንነት ቤተ-መጻሕፍትና እዩ — ዝሞላ ክዕሊ ዘለና ማለት እዩ፣ ዝደሓረ ክዕሊ ገና ዝሰርሕልና እዩ። ዝተወሃበ ቁጽሪ የለን።",
    stats: { total: "ሀብታት ብሕታዊ", subjects: "ትምህርቲ", cells: "ክዕሊ", filled: "ዝተመልአ" },
    filters: { label: "መርገጽታት", allStreams: "ኩሉ ፍልውላይ", allTypes: "ኩሉ ዓይነት" },
    totals: { byGrade: "ብማሕበር", byContentType: "ብዓይነት ትሕትና", byStream: "ብፍልውላይ" },
    premium: {
      title: "ገለ ሀብታት ፕሪሚየም እዮም",
      body: "ነጻ ሞክሮ 14 ንቁ መዓልታት ኩሉ ክተርክብ ይህብኩም — ስም ኣካውንትኩም ይጸንሕ፣ ብዝኾነ ግዜ ክትዕገስ ትኽእሉ።",
      cta: "ነጻ ሞክሮ ጀምር",
      secondary: "ቤተ-መጻሕፍቲ ርኣይ",
    },
  },
  notFound: {
    eyebrow: "ጌጋ 404",
    title: "ዘይተረኽበ ገጽ",
    body: "እትደሊ ገጽ ኣብዚ ቤተ-መጻሕፍቲ የለን።",
    homeCta: "ናብ Learnyx Academy ET 🇪🇹 ተመለስ",
    footerNote: "Learnyx Academy ET 🇪🇹 — ክፍሊ ፈተነ ተዓወታዊ ክኸውን ኣይግብኦን።",
  },
  partner: {
    noPayoutsYet: "ክፍሊት የለን. ትሕትና ክፍሊትኩም {{min}} ETB ምስ በጺሐ፣ ናብ ሚዘብር ሂሳብኩም ይልኣክዎ ኣብዚ ይርኢ።",
    partnerBadge: "ሻርኽቲ Learnyx",
    pausedNotice: "ሓድሽ ሪፈራል ተዓጊቡ ኣሎ። ግን ዓብይታኹም እና ታሪኽ ክፍሊት ትሕቲ እዚ ገጽ ብምሉእ ይርኢ። ዝጠፍኦ የሎን።",
    yourLink: "ናይኩም ኣጋይነት",
    copied: "ተቐዲሑ",
    copy: "ቐዲ",
    visits: "ረኣይቲ",
    signups: "ምዝገባ",
  },
};

function deepMerge(base, add) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(add)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] = deepMerge(base?.[k] && typeof base[k] === "object" ? base[k] : {}, v);
    } else if (typeof out[k] !== "string") {
      out[k] = v;
    }
  }
  return out;
}

const langMap = { am, om, ti };
for (const lang of Object.keys(langMap)) {
  const file = path.join(ROOT, "src/i18n", lang, "pages.json");
  const current = JSON.parse(readFileSync(file, "utf8"));
  const merged = deepMerge(current, langMap[lang]);
  writeFileSync(file, JSON.stringify(merged, null, 2) + "\n");
  console.log(`${lang}: public pages translations merged`);
}
console.log("done");
