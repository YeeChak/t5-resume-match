"""Public service entrypoints and contract test locations."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Module:
    key: str
    entrypoint: str
    example: str
    tests: str


MODULES = {
    key: Module(
        key,
        f"backend.modules.{key}.public:{service}",
        f"examples.providers.{key}:{service}",
        f"tests/{key}",
    )
    for key, service in (
        ("resume", "ResumeService"),
        ("jobs", "JobsService"),
        ("diagnosis", "DiagnosisService"),
        ("analytics", "AnalyticsService"),
    )
}
