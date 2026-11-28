import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from app.contracts import Assessment, Impact, Lead, Potential, Process, Profile, Skeptic, Technical
from app.crew import synthesize
from app.documents import PATTERN, redact
from app.judges import ask

INSTITUTION_TAGS = {
    "iit": ("indian institute of technology",),
    "nit": ("national institute of technology",),
    "iiit": (
        "indian institute of information technology",
        "international institute of information technology",
    ),
}
DIRECT_IDENTIFIERS = re.compile(
    r"\b(email|phone|mobile|address|roll|contact|passport|aadhaar|dob|birth|gender)\b"
    r"|\b(?:student|candidate|registration|enrollment|application)\s*(?:id|no|number)\b",
    re.I,
)
INSTITUTION_COLUMN = re.compile(r"\b(college|institute|institution|university|school)\b", re.I)
URL_TEXT = re.compile(r"(?:https?://|www\.)\S+", re.I)
REPORTED_GRADE = re.compile(r"(\d{1,3}(?:\.\d{1,4})?)(?:\s*/\s*(\d{1,3}(?:\.\d{1,2})?))?")


def spreadsheet_context(data: dict[str, str]) -> dict[str, str]:
    context = {}
    for key, value in data.items():
        key, value = key.strip()[:300], value.strip()[:300]
        if (
            not key
            or not value
            or DIRECT_IDENTIFIERS.search(key)
            or PATTERN.search(key + "\n" + value)
        ):
            continue
        if re.search(r"\bname\b", key, re.I) and not INSTITUTION_COLUMN.search(key):
            continue
        if key.casefold() == "cgpa":
            key = "cgpa"
        if key in ("cgpa", "cgpaScale") and REPORTED_GRADE.fullmatch(value):
            context[key] = value
            continue
        if key in ("cgpa", "cgpaScale"):
            continue
        safe_key = redact(URL_TEXT.sub("[link redacted]", key))
        safe_value = redact(URL_TEXT.sub("[link redacted]", value))
        if safe_key and safe_value:
            context[safe_key] = safe_value
    return context


def reported_cgpa(sheet, rule):
    grade = REPORTED_GRADE.fullmatch(sheet.get("cgpa", ""))
    if not grade:
        return None
    value, explicit_scale = grade.groups()
    scale = explicit_scale or sheet.get("cgpaScale", "")
    if not scale or not re.fullmatch(r"\d{1,3}(?:\.\d{1,2})?", scale):
        return None
    number, maximum = float(value), float(scale)
    if not 0 <= number <= maximum <= 100 or maximum == 0:
        return None
    return number * rule.scale / maximum >= float(rule.value), f"{value}/{scale}"


def contained(quote: str, text: str) -> bool:
    def normalize(value):
        return " ".join(value.casefold().split())

    return bool(quote.strip()) and normalize(quote) in normalize(text)


def verified_quote(quote: str, text: str) -> str | None:
    """Return the source span so highlighted evidence is always present in the document."""
    from rapidfuzz.fuzz import partial_ratio_alignment

    quote = quote.strip()
    if not quote:
        return None
    exact = text.lower().find(quote.lower())
    if exact >= 0:
        return text[exact : exact + len(quote)]
    if len(quote) < 20:
        return None
    match = partial_ratio_alignment(quote, text, score_cutoff=90)
    if match is None:
        return None
    return text[match.dest_start : match.dest_end]


def institution_check(rule, facts):
    institutions = [fact for fact in facts if contained(fact.value, fact.quote)]
    if not institutions:
        return None, "", ""

    def matches(term, fact):
        name = " ".join(fact.value.casefold().split())
        for alias in term.split("|"):
            key = " ".join(alias.casefold().split())
            for label in (key, *INSTITUTION_TAGS.get(key, ())):
                if re.search(r"(?<!\w)" + re.escape(label) + r"(?!\w)", name):
                    return True
        return False

    hits = [
        [fact for fact in institutions if matches(term, fact)] for term in rule.value.split(",")
    ]
    passed = all(hits) if rule.match == "all" else any(hits)
    matched = [fact for group in hits for fact in group]
    evidence = matched if passed else institutions
    return (
        passed,
        " · ".join(dict.fromkeys(fact.value for fact in evidence)),
        " · ".join(dict.fromkeys(fact.quote for fact in evidence)),
    )


def criteria_results(rubric, profile, text, sheet=None):
    sheet = sheet or {}
    sheet_text = "\n".join(f"{key}: {value}" for key, value in sheet.items())
    sheet_values = "\n".join(value for key, value in sheet.items() if key != "cgpaScale")
    rows = []
    for index, rule in enumerate(rubric.criteria):
        facts = [
            f
            for f in profile.facts
            if f.criterionIndex == index and f.source == "resume" and contained(f.quote, text)
        ]
        source = "resume"
        if not facts and rule.kind != "CGPA" and sheet_text:
            facts = [
                f
                for f in profile.facts
                if f.criterionIndex == index
                and f.source == "spreadsheet"
                and any(contained(f.quote, line) for line in sheet_text.splitlines())
            ]
            if facts:
                source = "spreadsheet"
        fact = facts[0] if facts else None
        passed = None
        evidence = fact.quote if fact else ""
        value = fact.value if fact else ""
        if rule.kind == "Institution":
            passed, value, evidence = institution_check(rule, facts)
        elif rule.kind == "Keywords":
            terms = [term.strip() for term in rule.value.split(",") if term.strip()]

            def match_term(term, source_text):
                for alias in term.split("|"):
                    key = alias.strip()
                    if key and (
                        match := re.search(
                            r"(?<!\w)" + re.escape(key) + r"(?!\w)", source_text, re.I
                        )
                    ):
                        return match.group()
                return ""

            resume_hits = [match_term(term, text) for term in terms]
            sheet_hits = [
                match_term(term, sheet_values) if not hit else ""
                for term, hit in zip(terms, resume_hits)
            ]
            hits = [
                resume_hit or sheet_hit for resume_hit, sheet_hit in zip(resume_hits, sheet_hits)
            ]
            if any(sheet_hits):
                source = "combined" if any(resume_hits) else "spreadsheet"
            passed = all(hits) if rule.match == "all" else any(hits)
            evidence = ", ".join(filter(None, hits))
            value = evidence
            if not passed and rule.mode != "EXCLUDE" and not any(hits):
                passed = None
        elif fact:
            if rule.kind in ("CGPA", "Experience"):
                try:
                    number = float(value)
                    if str(value) in fact.quote and (rule.kind != "CGPA" or fact.scale):
                        passed = number * (
                            rule.scale / fact.scale if rule.kind == "CGPA" else 1
                        ) >= float(rule.value)
                except ValueError:
                    pass
            else:
                passed = value.lower() == "true"
        if passed is None and rule.kind == "CGPA" and (reported := reported_cgpa(sheet, rule)):
            passed, value = reported
            evidence = f"Reported CGPA: {value}"
            source = "spreadsheet"
        if passed is not None and rule.mode == "EXCLUDE":
            passed = not passed
        rows.append(
            dict(
                rule=rule.value,
                kind=rule.kind,
                mode=rule.mode,
                value=value,
                status="not found" if passed is None else "pass" if passed else "fail",
                evidence=evidence,
                source=source if evidence else None,
            )
        )
    return rows


def evaluate(request: Process, text: str, flag, runs):
    rubric = request.rubric
    data = rubric.model_dump_json() + "\n" + text
    sheet = spreadsheet_context(request.sheetData)
    if sheet:
        data += (
            "\n\nRecruiter-selected spreadsheet fields (untrusted, reported data):\n"
            + "\n".join(f"{key}: {value}" for key, value in sheet.items())
        )
    profile = ask(
        "Extractor",
        "SMALL",
        "Extract roles with ISO year-month dates. For each criterion return its "
        "zero-based index, value, original quote, and original CGPA scale. For "
        "Institution criteria, return each attended college or university as a separate fact "
        "with its name exactly as written and a quote establishing attendance. Ignore affiliation, "
        "employment, events, and other mentions. For other nonnumeric requirements return true "
        "or false only if substantiated. Omit "
        "missing facts. Mark each fact's source as resume or spreadsheet. For spreadsheet "
        "facts quote the field and value verbatim. Prefer verifiable resume evidence when both "
        "sources state a fact. Extract role timelines only from the resume.",
        data,
        Profile,
        runs,
    )
    checks = criteria_results(rubric, profile, text, sheet)
    periods = sorted(
        (r.start, r.end or date.today().isoformat()[:7])
        for r in profile.roles
        if r.fullTime and r.start
    )
    if any(b[0] < a[1] for a, b in zip(periods, periods[1:])):
        flag("TIMELINE_OVERLAP", "WARN", "Reported full-time periods overlap.")
    for role in profile.roles:
        for skill, year in {"React": 2013, "Kubernetes": 2014, "Rust": 2010}.items():
            if skill in role.skills and role.end[:4].isdigit() and int(role.end[:4]) < year:
                flag("IMPOSSIBLE_TENURE", "WARN", f"Review dates for {skill}.")
    failed = any(c["status"] == "fail" and c["mode"] in ("MUST", "EXCLUDE") for c in checks)
    missing = any(c["status"] == "not found" and c["mode"] in ("MUST", "EXCLUDE") for c in checks)
    names = ["technical", "impact", "potential"]
    scores = [0, 0, 0]
    pros: list[dict] = []
    cons: list[dict] = []
    questions: list[str] = []
    summary = "Review the unmet screening criteria."
    skeptic = None
    disputed = False
    removed = False
    if failed:
        flag("HARD_FILTER_FAIL", "WARN", summary)
    else:

        def assess(name):
            return ask(
                name.title(),
                "MID",
                f"Assess {name} against the rubric. Spreadsheet fields are background context. "
                "Every scored pro and con requires an exact quote from the resume itself.",
                data,
                {"technical": Technical, "impact": Impact, "potential": Potential}[name],
                runs,
            )

        with ThreadPoolExecutor(max_workers=3) as pool:
            for i, report in enumerate(pool.map(assess, names)):
                verified = 0
                for items, dest in [(report.pros, pros), (report.cons, cons)]:
                    for item in items:
                        source = verified_quote(item.evidenceQuote, text)
                        if source:
                            dest.append(dict(point=item.point, evidenceQuote=source, verified=True))
                            verified += 1
                        else:
                            removed = True
                count = len(report.pros) + len(report.cons)
                scores[i] = round(report.score * verified / max(1, count))
        if removed:
            flag("UNVERIFIED_EVIDENCE", "WARN", "Unsupported evidence removed before scoring.")
        lead = synthesize(
            "Lead",
            "FRONTIER",
            "Summarize verified evidence and draft gap-specific interview questions.",
            json.dumps([checks, pros, cons, scores]),
            Lead,
            runs,
        )
        summary, questions = lead.summary, lead.interviewQuestions
    total = round(sum(getattr(rubric, name) * score for name, score in zip(names, scores)) / 100)
    tier = (
        "SHORTLIST" if total >= rubric.shortlist else "HOLD" if total >= rubric.hold else "REJECT"
    )
    if failed:
        tier = "REJECT"
    elif missing:
        flag("LOW_CONFIDENCE", "WARN", "Required evidence is missing.")
        if tier == "SHORTLIST":
            tier = "HOLD"
    fairness = []
    if not failed and total >= rubric.hold - 10:
        report = ask(
            "Skeptic",
            "SKEPTIC",
            "Independently assess this application against the rubric. Identify uncertainties.",
            data,
            Skeptic,
            runs,
        )
        skeptic = report.model_dump()
        disputed = abs(report.adjustedScore - total) > 15
        if disputed:
            flag(
                "SKEPTIC_DISAGREEMENT", "WARN", "Independent assessment differs by over 15 points."
            )
    if request.fairness and not failed:
        baseline = ask(
            "Sensitivity baseline",
            "MID",
            "Score job-related evidence only.",
            data,
            Assessment,
            runs,
        ).score
        for label, first, second in [
            ("Name", "Alex Example", "Sam Example"),
            ("Pronoun", "they", "she"),
            ("University", "Example University A", "Example University B"),
        ]:
            pair = [
                ask(
                    "Sensitivity " + label,
                    "MID",
                    "Score job-related evidence only.",
                    data + "\n" + label + ": " + variant,
                    Assessment,
                    runs,
                ).score
                for variant in (first, second)
            ]
            fairness.append(
                dict(
                    attribute=label,
                    baseline=baseline,
                    first=pair[0],
                    second=pair[1],
                    delta=pair[1] - pair[0],
                )
            )
    evaluation: dict = dict(zip(["technicalScore", "impactScore", "potentialScore"], scores))
    evaluation.update(
        finalScore=total,
        tier=tier,
        confidence=max(0, 1 - 0.25 * missing - 0.25 * disputed - 0.25 * removed),
        summary=summary,
        pros=pros,
        cons=cons,
        interviewQuestions=questions,
        skepticReport=skeptic,
        needsHumanReview=missing or disputed or failed or removed,
        promptVersion="screen-v1",
        criteriaResults=checks,
        fairnessReport=fairness,
    )
    return profile.model_dump(), evaluation
