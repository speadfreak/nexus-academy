#!/usr/bin/env python3
"""Add the cinematic-nav i18n keys to all 4 languages.

New keys (landing.json → nav.*):
  howItWorks — the nav label fix ("how it works" → "How it works")
  openMenu / closeMenu — mobile menu a11y labels

hero.title1/2/3 added for am/om/ti so the rotating headline is localized
(vocabulary grounded in each language's own existing approved strings —
no invented words: AM ትምህርት/መደብ/ቤተ-መጻሕፍት, TI ትምህርቲ/መደብ/ቤተ-መጻሕፍቲ,
OM gabaasa/kutaa/kuusaa all appear in the current om/ti/am landing.json).
"""
import json
import collections

NAV = {
    "en": {"howItWorks": "How it works", "openMenu": "Open menu", "closeMenu": "Close menu"},
    "am": {"howItWorks": "እንዴት እንደሚሰራ", "openMenu": "ሜኑ ክፍት", "closeMenu": "ሜኑ ዝጋ"},
    "om": {"howItWorks": "Akkamitti akka hojjetu", "openMenu": "Menu banaa", "closeMenu": "Menu cufi"},
    "ti": {"howItWorks": "ከመይ ከም ዝሰርሕ", "openMenu": "ሜኑ ክፈት", "closeMenu": "ሜኑ ዕጋ"},
}

HERO_TITLES = {
    "am": ["ሁሉም ትምህርት።", "ሁሉም መደብ።", "አንድ የተደራጀ ቤተ-መጻሕፍት።"],
    "om": ["Gabaasa hunda.", "Kutaa hunda.", "Kuusaa qindaa'e tokko."],
    "ti": ["ኩሉ ትምህርቲ።", "ኩሉ መደብ።", "ሓንቲ ዝተደላለ ቤተ-መጻሕፍቲ።"],
}

for lang in ("en", "am", "om", "ti"):
    path = f"src/i18n/{lang}/landing.json"
    with open(path, encoding="utf-8") as f:
        d = json.load(f, object_pairs_hook=collections.OrderedDict)
    nav = d.setdefault("nav", collections.OrderedDict())
    for k, v in NAV[lang].items():
        nav[k] = v
    if lang in HERO_TITLES:
        hero = d.setdefault("hero", collections.OrderedDict())
        t1, t2, t3 = HERO_TITLES[lang]
        hero["title1"], hero["title2"], hero["title3"] = t1, t2, t3
    with open(path, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"{lang}: nav keys = {sorted(NAV[lang])} + hero titles {'set' if lang in HERO_TITLES else 'kept (en)'}")
