from typing import Literal

from pydantic import BaseModel, Field, model_validator


class Criterion(BaseModel):
    kind: Literal["CGPA", "Keywords", "Degree", "Institution", "Experience", "Location", "Custom"]
    mode: Literal["MUST", "SHOULD", "EXCLUDE"]
    value: str = Field(min_length=1, max_length=300)
    scale: float = Field(default=10, ge=0, le=100)
    match: Literal["any", "all"] = "any"
    weight: int = Field(default=1, ge=0, le=100)

    @model_validator(mode="after")
    def bounds(self):
        # Gemini's response schema supports minimum, but not exclusiveMinimum.
        if self.scale <= 0:
            raise ValueError("Criterion scale must be positive")
        if not self.value.strip():
            raise ValueError("Enter a criterion")
        if self.kind == "Institution" and any(
            not alias.strip() for term in self.value.split(",") for alias in term.split("|")
        ):
            raise ValueError("Enter an institution for every term or alias")
        if self.kind in ("CGPA", "Experience"):
            maximum = self.scale if self.kind == "CGPA" else 80
            if not 0 <= float(self.value) <= maximum:
                raise ValueError("Criterion outside scale")
        return self


class Rubric(BaseModel):
    mustHave: list[str]
    niceToHave: list[str]
    technical: int = Field(ge=0, le=100)
    impact: int = Field(ge=0, le=100)
    potential: int = Field(ge=0, le=100)
    shortlist: int = Field(ge=1, le=100)
    hold: int = Field(ge=0, le=99)
    criteria: list[Criterion]

    @model_validator(mode="after")
    def bounds(self):
        if self.technical + self.impact + self.potential != 100 or self.hold >= self.shortlist:
            raise ValueError("Invalid weights or thresholds")
        return self


class Bias(BaseModel):
    phrase: str
    issue: str
    suggestion: str


class Generation(BaseModel):
    rubric: Rubric
    biasFindings: list[Bias]


class Role(BaseModel):
    title: str
    company: str
    start: str
    end: str
    fullTime: bool
    skills: list[str]
    bullets: list[str]


class SkillTenure(BaseModel):
    skill: str
    years: float = Field(ge=0)


class Fact(BaseModel):
    criterionIndex: int
    value: str
    quote: str
    scale: float | None = None
    source: Literal["resume", "spreadsheet"] = "resume"


class Profile(BaseModel):
    roles: list[Role]
    skillTenure: list[SkillTenure] = Field(default_factory=list)
    totalYears: float
    gaps: list[str]
    education: list[str]
    facts: list[Fact]


class Evidence(BaseModel):
    point: str
    evidenceQuote: str


class Assessment(BaseModel):
    score: int = Field(ge=0, le=100)
    pros: list[Evidence]
    cons: list[Evidence]


class Technical(Assessment):
    missingMustHaves: list[str]
    depthNotes: list[str]


class Impact(Assessment):
    progression: str
    quantifiedOutcomes: list[Evidence]


class Potential(Assessment):
    adjacentSkills: list[str]
    learningVelocity: str
    nonObviousFit: str


class Lead(BaseModel):
    summary: str
    interviewQuestions: list[str]


class Skeptic(BaseModel):
    adjustedScore: int = Field(ge=0, le=100)
    challenges: list[str]


class Process(BaseModel):
    candidateId: str
    jobId: str
    runId: str
    rubricId: str
    rubricVersion: int
    rubric: Rubric
    fileUrl: str | None = None
    filePath: str
    driveId: str | None = Field(default=None, pattern=r"^[a-zA-Z0-9_-]{10,160}$")
    fairness: bool = False
    sheetData: dict[str, str] = Field(default_factory=dict, max_length=101)


class Integrity(BaseModel):
    suspicious: bool
    confidence: float = Field(ge=0, le=1)
    excerpts: list[str]
