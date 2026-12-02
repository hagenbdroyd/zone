#!/usr/bin/env python3
"""Holt den Letterboxd-Feed über das Google-Skript und schreibt neue Tagebucheinträge fest in data/filme.json.

So bleiben Filme erhalten, auch wenn sie aus den letzten 50 Feed-Einträgen herausfallen.
Filme, die nicht im Export stehen, bekommen wie in der App die Kennung "s:titel-jahr".

Aufruf:  python3 werkzeug/feed_einarbeiten.py
"""
import json
import re
import unicodedata
import urllib.request
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent
ZIEL = WURZEL / "data" / "filme.json"


def feed_adresse():
    text = (WURZEL / "config.js").read_text(encoding="utf-8")
    treffer = re.search(r'ZONE_FEED\s*=\s*"([^"]+)"', text)
    if not treffer:
        raise SystemExit("Keine Feed-Adresse in config.js.")
    return treffer.group(1)


def alias(titel, jahr):
    """Muss genau aliasVon() in app.js entsprechen."""
    n = unicodedata.normalize("NFD", titel.lower())
    n = re.sub("[̀-ͯ]", "", n)
    return f"s:{re.sub(r'[^a-z0-9]+', '-', n)}-{jahr if jahr is not None else ''}"


def main():
    with urllib.request.urlopen(feed_adresse(), timeout=60) as antwort:
        feed = json.load(antwort)
    if feed.get("fehler") or not isinstance(feed.get("filme"), list):
        raise SystemExit(f"Feed nicht lesbar: {feed.get('fehler', 'unerwartete Antwort')}")

    daten = json.loads(ZIEL.read_text(encoding="utf-8"))
    nach_alias = {alias(f["titel"], f["jahr"]): f for f in daten["filme"]}
    neue_filme, neue_eintraege = [], 0

    for e in sorted(feed["filme"], key=lambda x: x.get("datum", "")):
        if not e.get("titel") or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", e.get("datum", "")):
            continue
        k = alias(e["titel"], e.get("jahr"))
        f = nach_alias.get(k)
        if f is None:
            f = {"id": k, "titel": e["titel"], "jahr": e.get("jahr"), "url": e.get("url") or "https://letterboxd.com",
                 "eingetragen": e["datum"], "wertung": None, "gesehen": [], "liebling": None, "herz": False,
                 "zuletzt": e["datum"], "neu": True}
            daten["filme"].append(f)
            nach_alias[k] = f
            neue_filme.append(e["titel"])
        if any(g["datum"] == e["datum"] for g in f["gesehen"]):
            continue
        f["gesehen"].append({"datum": e["datum"], "wertung": e.get("wertung"), "wieder": bool(e.get("wieder"))})
        f["gesehen"].sort(key=lambda g: g["datum"])
        neue_eintraege += 1
        if e["datum"] >= f["zuletzt"]:
            f["zuletzt"] = e["datum"]
            if e.get("wertung") is not None:
                f["wertung"] = e["wertung"]
            if e.get("herz"):
                f["herz"] = True

    if neue_eintraege:
        ZIEL.write_text(json.dumps(daten, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{neue_eintraege} neue Tagebucheinträge, {len(neue_filme)} neue Filme: {', '.join(neue_filme) or '–'}")


if __name__ == "__main__":
    main()
