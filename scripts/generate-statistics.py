"""Run uv run --no-project scripts/generate-statistics.py <FAA annual XLSX> from the repo root.

Read only published tables. The workbook stores hidden historical columns
and working notes. Review headings, notes and ranges when changing editions.
"""
import json
import re
import subprocess
import sys
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

OUTPUT = Path("src/services/airmen/statistics-data.ts")
SOURCE = "https://www.faa.gov/data_research/aviation_data_statistics/civil_airmen_statistics/2025_Active_Civil_Airmen_Statistics_FINAL.xlsx"
YEAR = 2025
# Subtotals, including Alaskan Region, never inherit a USPS code.
STATES = {
    "Iowa": "IA",
    "Kansas": "KS",
    "Kentucky": "KY",
    "Missouri": "MO",
    "Nebraska": "NE",
    "Tennessee": "TN",
    "Connecticut": "CT",
    "Delaware": "DE",
    "District of Columbia": "DC",
    "Maine": "ME",
    "Maryland": "MD",
    "Massachusetts": "MA",
    "New Hampshire": "NH",
    "New Jersey": "NJ",
    "New York": "NY",
    "North Carolina": "NC",
    "Pennsylvania": "PA",
    "Rhode Island": "RI",
    "Vermont": "VT",
    "Virginia": "VA",
    "West Virginia": "WV",
    "Illinois": "IL",
    "Indiana": "IN",
    "Michigan": "MI",
    "Minnesota": "MN",
    "North Dakota": "ND",
    "Ohio": "OH",
    "South Dakota": "SD",
    "Wisconsin": "WI",
    "Colorado": "CO",
    "Idaho": "ID",
    "Montana": "MT",
    "Oregon": "OR",
    "Utah": "UT",
    "Washington": "WA",
    "Wyoming": "WY",
    "Alabama": "AL",
    "Florida": "FL",
    "Georgia": "GA",
    "Puerto Rico": "PR",
    "South Carolina": "SC",
    "Virgin Islands": "VI",
    "Arkansas": "AR",
    "Louisiana": "LA",
    "Mississippi": "MS",
    "New Mexico": "NM",
    "Oklahoma": "OK",
    "Texas": "TX",
    "American Samoa": "AS",
    "Arizona": "AZ",
    "California": "CA",
    "Guam": "GU",
    "Hawaii": "HI",
    "Nevada": "NV",
    "North Mariana Islands": "MP",
    "AA (Americas)": "AA",
    "AE (Europe and Canada)": "AE",
    "AP (Pacific)": "AP",
    "Federated States of Micronesia": "FM",
    "Marshall Islands": "MH",
    "Palau": "PW"
}

# Each published name maps to a selector and its default group.
CATEGORIES = {
    "Pilot--Total": ("pilot_total", "Pilot"),
    "Student": ("student", "Pilot"),
    "Recreational (only)": ("recreational", "Pilot"),
    "Sport (only)": ("sport", "Pilot"),
    "Private": ("private", "Pilot"),
    "Commercial": ("commercial", "Pilot"),
    "Airline Transport": ("airline_transport", "Pilot"),
    "Rotorcraft (only)": ("rotorcraft_only", "Pilot"),
    "Glider (only)": ("glider_only", "Pilot"),
    "Pilot Total w/o Student Category": ("pilot_total_excluding_student", "Pilot"),
    "Flight Instructor Certificates": ("flight_instructor", "Flight Instructor"),
    "Instrument Ratings": ("instrument_ratings", "Instrument Ratings"),
    "Remote Pilots": ("remote_pilot", "Remote Pilot"),
    "Non Pilot--Total": ("nonpilot_total", "Non Pilot"),
    "Mechanic": ("mechanic", "Non Pilot"),
    "Repairmen": ("repairman", "Non Pilot"),
    "Parachute Rigger": ("parachute_rigger", "Non Pilot"),
    "Ground Instructor": ("ground_instructor", "Non Pilot"),
    "Dispatcher": ("dispatcher", "Non Pilot"),
    "Flight Navigator": ("flight_navigator", "Non Pilot"),
    "Flight Attendant": ("flight_attendant", "Non Pilot"),
    "Flight Engineer": ("flight_engineer", "Non Pilot"),
    "Total Pilots": ("pilot_total", "Pilot"),
    "Students": ("student", "Pilot"),
    "Misc.": ("miscellaneous", "Pilot"),
    "Flight Instructor": ("flight_instructor", "Flight Instructor"),
    "Total Non Pilot Airmen": ("nonpilot_total", "Non Pilot"),
    "Recreational": ("recreational", "Pilot"),
    "Sport": ("sport", "Pilot"),
    "Remote Pilot Certificates": ("remote_pilot", "Remote Pilot"),
    "Control Tower Operator": ("control_tower_operator", "Non Pilot"),
    "Repairman": ("repairman", "Non Pilot"),
    "Repairman Light Sport Aircraft": ("repairman_light_sport_aircraft", "Non Pilot"),
    "Authorized Aircraft Instr.": ("authorized_aircraft_instructor", "Non Pilot"),
    "Total": ("pilot_total", "Pilot"),
    "CFI": ("flight_instructor", "Flight Instructor"),
    "Remote Pilot": ("remote_pilot", "Remote Pilot")
}


def read_workbook(file):
    with ZipFile(file) as archive:
        strings = [
            "".join(t.text or "" for t in item.findall(".//{*}t"))
            for item in ET.fromstring(archive.read("xl/sharedStrings.xml"))
        ]
        workbook = ET.fromstring(archive.read("xl/workbook.xml"))
        for i, sheet in enumerate(workbook.findall(".//{*}sheet"), 1):
            name = sheet.attrib["name"]
            if name not in {"T1", "T5", "T13", "T14", "T17"}:
                continue
            root = ET.fromstring(archive.read(f"xl/worksheets/sheet{i}.xml"))
            cells = {}
            for cell in root.findall(".//{*}c"):
                value = cell.findtext("{*}v")
                if value:
                    text = strings[int(value)] if cell.get("t") == "s" else value
                    cells[cell.attrib["r"]] = " ".join(text.split())
            yield int(name[1:]), cells


def label(text):
    # Military labels have an attached marker digit. Other notes end in a slash.
    text = re.sub(r" (\d+,)*\d+/$|(?<=\))\d+$", "", text)
    return (
        text.replace("Recre- ational", "Recreational")
        .replace("Repair men", "Repairmen")
        .replace("(only )", "(only)")
    )


def category(text, table):
    name = label(text)
    if name not in CATEGORIES:
        raise ValueError(f"Review table {table} category {name}")
    key, group = CATEGORIES[name]
    if table in (1, 17) and key in {"private", "commercial", "airline_transport"}:
        group = "Airplane"
    return [key, name, group]


def value(text, table):
    if table == 13:
        if text == "N/Ap":
            return text
        age = float(text)
        if not 0 < age < 120 or abs(round(age, 1) - age) > 1e-9:
            raise ValueError(f"Unexpected age {text}")
        return round(age, 1)
    if not text.isdecimal():
        raise ValueError(f"Unexpected count {text}")
    return int(text)


def table_data(table, cells):
    if f"TABLE {table}" not in (cells.get("A1"), cells.get("D1")):
        raise ValueError(f"Unexpected sheet for table {table}")
    start, end = {1: (30, 48), 5: (83, 93), 13: (33, 41), 14: (83, 92), 17: (31, 46)}[table]
    notes = [cells[f"A{row}"] for row in range(start, end + 1)]
    rows = []
    if table in (1, 17):
        indices = [n for n in range(6, start - 1) if n != 10]
        if label(cells["A10"]) != "Airplane":
            raise ValueError("Review Airplane group")
        categories = [category(cells[f"A{n}"], table) for n in indices]
        for col in "BCDEFGHIJK":
            values = [value(cells[f"{col}{n}"], table) for n in indices]
            rows.append([int(cells[f"{col}5"]), None, None, values])
    else:
        columns = "BCDEFGHI" if table == 5 else "BCDEFGHIJ"
        categories = [category(cells[f"{col}6"], table) for col in columns]
        if table != 13 and not cells["D4" if table == 5 else "A4"].startswith(f"DECEMBER 31, {YEAR}"):
            raise ValueError("Review reporting period")
        for n in range(7, start - 1):
            area = None if table == 13 else label(cells[f"A{n}"])
            year = int(cells[f"A{n}"]) if table == 13 else YEAR
            values = [value(cells[f"{col}{n}"], table) for col in columns]
            rows.append([year, area, STATES.get(area), values])
    if table in (5, 14):
        if {r[1] for r in rows if r[2]} != STATES.keys() or len({r[1] for r in rows}) != len(rows):
            raise ValueError("Review state labels")
    elif [r[0] for r in rows] != list(range(YEAR, 2000 if table == 13 else YEAR - 10, -1)):
        raise ValueError("Review published years")
    if len({c[0] for c in categories}) != len(categories):
        raise ValueError("Duplicate category")
    return {"table": table, "footnotes": notes, "categories": categories, "rows": rows}


def generate(file):
    sheets = dict(read_workbook(file))
    tables = [table_data(i, sheets[i]) for i in (1, 5, 14, 17, 13)]
    selectors = sorted({category[0] for table in tables for category in table["categories"]})
    source = f"""/**
 * @fileoverview FAA U.S. Civil Airmen Statistics. Generated by scripts/generate-statistics.py.
 * @module services/airmen/statistics-data
 */

/** Official workbook for this edition. */
export const statisticsUrl = {json.dumps(SOURCE)};
/** Statistics selectors span all tables, independently of registry codes. */
export const certificates = {json.dumps(selectors)} as const;

interface Table {{
  categories: [certificate: typeof certificates[number], label: string, group: string][];
  footnotes: string[];
  rows: [year: number, area: string | null, state: string | null, values: (number | 'N/Ap')[]][];
  table: number;
}}

/** Rows in publication order, with values aligned to categories. */
export const statisticsTables: Table[] = {json.dumps(tables, ensure_ascii=False)};
"""
    return subprocess.run(
        ["node_modules/.bin/biome", "format", f"--stdin-file-path={OUTPUT}"],
        input=source, stdout=subprocess.PIPE, text=True, check=True, timeout=30,
    ).stdout


if __name__ == "__main__":
    OUTPUT.write_text(generate(sys.argv[1]), encoding="utf-8")
