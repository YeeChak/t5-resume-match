"""Read legacy profiles and atomically persist the current local format."""

import json
import os
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException

from backend.core.profile_models import ModelConfig, SavedProfile


def read_profiles(path: Path) -> tuple[dict[str, SavedProfile], dict[str, str]]:
    profiles, assignments = {}, {}
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict) or raw.get("version") not in (1, 2):
        raise ValueError("invalid settings file")
    if raw["version"] == 1:
        for module, values in raw["modules"].items():
            identifier = "imported-" + module
            profiles[identifier] = SavedProfile(
                name=module + " 配置", config=ModelConfig.model_validate(values)
            )
            assignments[module] = identifier
    else:
        profiles = {
            identifier: SavedProfile.model_validate(value)
            for identifier, value in raw["profiles"].items()
        }
        assignments = raw["assignments"]
    return profiles, assignments


def write_profiles(path: Path, profiles: dict[str, SavedProfile], assignments: dict[str, str]):
    temp = path.with_name(path.name + "." + uuid4().hex + ".tmp")
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        serializable = {
            identifier: {
                "name": profile.name,
                "config": {
                    **profile.config.model_dump(exclude={"api_key"}),
                    "api_key": profile.config.api_key.get_secret_value(),
                },
            }
            for identifier, profile in profiles.items()
        }
        descriptor = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
            json.dump(
                {"version": 2, "profiles": serializable, "assignments": assignments},
                stream,
                ensure_ascii=False,
            )
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp, path)
    except OSError:
        raise HTTPException(503, "本机配置保存失败，当前 AI 配置未改变。") from None
    finally:
        try:
            temp.unlink(missing_ok=True)
        except OSError:
            pass
