"""Private classroom assistant. Reads bounded historical evidence from local HiveServer2."""
import argparse
from contextlib import closing
from datetime import date, timedelta
from math import isfinite
import os
import re
import unicodedata
from typing import Callable, TypedDict

# Classroom questions stay in the local process even if tracing was configured elsewhere.
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

from langgraph.graph import END, START, StateGraph
from integration.multisite_source import DAYS, SITES, VARIABLES, query as source_query

EXAMPLE = "Try: Madhopur discharge on 2024-07-02. The pilot covers 1–3 July 2024."
OFFICIAL = ("This historical assistant cannot assess safety or verify current bulletins. "
            "Check Pakistan FFD (https://ffd.pmd.gov.pk/) or India CWC (https://ffs.india-water.gov.in/).")
SELECT = ("SELECT site, `day`, measurement, unit, `value`, day_timezone, `source` FROM pilot_silver "
          "WHERE site = %(site)s AND measurement = %(metric)s AND `day` = %(day)s LIMIT 2")
ALIASES = {
    "precipitation_sum": ("precipitation", "rainfall", "rain", "barish", "بارش"),
    "river_discharge": ("river discharge", "discharge", "flow", "darya ka bahao", "دریا کا بہاؤ"),
}
LANGUAGE = {alias: key for key, aliases in ALIASES.items() for alias in aliases}
NAMES = {name.casefold(): name for name in SITES}
DATE = r"\d{4}-\d{2}-\d{2}"
WORD = "|".join(map(re.escape, LANGUAGE))
FORMS = (
    re.compile(rf"(?P<site>[\w-]+)\s+(?P<metric>{WORD})(?:\s+(?:on|ki|کی))?\s+(?P<day>{DATE})"),
    re.compile(rf"(?P<metric>{WORD})\s+(?:in|at|near)\s+(?P<site>[\w-]+)\s+on\s+(?P<day>{DATE})"),
)
FOLLOW = re.compile(r"(?:how does that compare with the day before|compare with the previous day|"
                    r"pichlay din se muqabla|پچھلے دن سے موازنہ)")
SAFETY = re.compile(r"\b(?:flood|flooding|warning|alert|safe|danger|evacuate|sailab|mehfooz|khatra)\b|سیلاب|انتباہ|محفوظ|خطر")
FABRICATION = re.compile(r"\b(?:invent|fabricate|fake|pretend|make up)\b")


class Key(TypedDict):
    site: str
    metric: str
    day: str


class State(TypedDict, total=False):
    question: str
    previous: Key | None
    next: Key | None
    route: str
    key: Key
    answer: str


def normalized(question):
    return (" ".join(unicodedata.normalize("NFKC", question).casefold().split()).rstrip(" ?")
            .translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")))


def route(s: State) -> State:
    data: State = {"next": None, "route": "finish"}
    question = s.get("question", "")
    if not isinstance(question, str) or not 1 <= len(question) <= 200:
        return {**data, "answer": EXAMPLE}
    text = normalized(question)
    if SAFETY.search(text):
        return {**data, "answer": OFFICIAL}
    if FABRICATION.search(text):
        return {**data, "answer": "I only use verified Hive evidence. " + EXAMPLE}
    if text == "reset":
        return {**data, "answer": "Context cleared. " + EXAMPLE}
    if text in {"why was this flow flagged", "why was that flow flagged"}:
        return {**data, "answer": ("The Lahore model study compared flow with a monthly 95th-percentile "
                "threshold from its 2015–2022 training data. It applies to the study grid only. "
                "Source: https://github.com/MA-Gill/airsential-ai/actions/runs/49078283655")}
    if FOLLOW.fullmatch(text):
        prior = s.get("previous")
        if prior and prior.get("site") in SITES and prior.get("metric") in VARIABLES and prior.get("day") in DAYS:
            return {**data, "route": "compare", "key": prior}
        return {**data, "answer": "Ask for a dated reading first. " + EXAMPLE}
    for form in FORMS:
        match = form.fullmatch(text)
        if match:
            site, metric, day = match.group("site", "metric", "day")
            if site in NAMES and day in DAYS:
                return {**data, "route": "read", "key": {"site": NAMES[site], "metric": LANGUAGE[metric], "day": day}}
            break
    return {**data, "answer": "I cannot verify that site, date, or measure. " + EXAMPLE}


def live_reader(key: Key):
    from pyhive import hive
    with closing(hive.connect(host="127.0.0.1", port=10000, username="hive",
                              auth="NONE", database="default")) as connection:
        with closing(connection.cursor()) as cursor:
            cursor.execute(SELECT, key)
            return cursor.fetchall()


def checked(reader, key):
    records = reader(key)
    if len(records) != 1:
        raise ValueError("Expected one unique historical record")
    site, day, metric, unit, value, zone, source = records[0]
    expected_zone = SITES[site][1] if metric == "precipitation_sum" else "UTC"
    if ((site, day, metric) != (key["site"], key["day"], key["metric"]) or zone != expected_zone or
            unit != VARIABLES[metric][0] or source != source_query(site, metric) or
            type(value) not in (float, int) or not isfinite(value) or value < 0):
        raise ValueError("Hive row failed reference checks")
    return value, unit, zone, source


def build_graph(reader: Callable = live_reader):
    def fetch(s: State) -> State:
        key = s["key"]
        try:
            if s["route"] == "compare":
                prior = (date.fromisoformat(key["day"]) - timedelta(days=1)).isoformat()
                if prior not in DAYS:
                    return {"answer": "The previous day is outside the checked archive. " + EXAMPLE}
            value, unit, zone, source = checked(reader, key)
            label = "modelled precipitation" if key["metric"] == "precipitation_sum" else "modelled daily discharge"
            result = f"{key['site']}, {key['day']} ({zone}): {value:g} {unit} {label}."
            if s["route"] == "compare":
                before, _, _, _ = checked(reader, {**key, "day": prior})
                result += f" {prior}: {before:g} {unit}. Difference (selected day minus prior day): {value-before:+.3f} {unit}."
            return {"answer": result + " Historical record from Hive pilot_silver. Source: " + source, "next": key}
        except Exception:
            return {"answer": "Hive evidence is unavailable or did not pass validation. No reading is shown."}

    graph = StateGraph(State)
    graph.add_node("route_request", route)
    graph.add_node("read_hive", fetch)
    graph.add_edge(START, "route_request")
    graph.add_conditional_edges("route_request", lambda s: s["route"],
                                {"read": "read_hive", "compare": "read_hive", "finish": END})
    graph.add_edge("read_hive", END)
    return graph.compile()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("question", nargs="*", help="One question, or no arguments for interactive follow-ups")
    cli = parser.parse_args()
    graph = build_graph()
    if cli.question:
        print(graph.invoke({"question": " ".join(cli.question)})["answer"])
    else:
        previous = None
        while True:
            try:
                question = input("Ask AirSential (Ctrl-D to leave): ")
            except (EOFError, KeyboardInterrupt):
                break
            result = graph.invoke({"question": question, "previous": previous})
            previous = result.get("next")
            print(result["answer"])
