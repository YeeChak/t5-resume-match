"""Check repository hygiene locally and enforce branch policy in CI."""

import argparse
import os
import subprocess
import sys
from pathlib import PurePosixPath

from backend.core.config import ROOT

MAINTENANCE_PREFIXES = {"feat", "fix", "chore", "docs", "test", "refactor"}


def violations(paths):
    errors = []
    for path in paths:
        file = PurePosixPath(path)
        if (
            file.name in (".env", "ai-settings.json")
            or any(part in file.parts for part in (".runtime", "__pycache__"))
            or file.suffix in (".pyc", ".db", ".sqlite", ".sqlite3", ".db-wal", ".db-shm")
        ):
            errors.append(f"不应交付的本地文件: {path}")
        local = ROOT / path
        if local.is_file() and local.stat().st_size > 5 * 1024 * 1024:
            errors.append(f"超过 5 MiB，不应直接交付: {path}")
    return errors


def ci_gate(ref, target):
    """Return an error for unsupported refs/targets."""
    if target not in ("", "main"):
        return "FAIL: 维护 PR 必须指向 main。"
    if ref == "main":
        return "FAIL: PR 来源必须是维护分支。" if target else ""
    prefix, separator, name = ref.partition("/")
    if prefix not in MAINTENANCE_PREFIXES or not separator or not name:
        return "FAIL: 请使用 feat/*、fix/*、chore/*、docs/*、test/* 或 refactor/* 维护分支。"
    # Git owns ref syntax validation. Pass the ref as an argument, never shell code.
    result = subprocess.run(
        ["git", "check-ref-format", "--branch", ref],
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    return "FAIL: 非法 Git 分支名。" if result.returncode else ""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ci", action="store_true", help="also check GitHub branch and target")
    args = parser.parse_args()
    if args.ci:
        ref = os.environ.get("GITHUB_HEAD_REF") or os.environ.get("GITHUB_REF_NAME", "")
        target = os.environ.get("GITHUB_BASE_REF", "")
        failure = ci_gate(ref, target)
        if failure:
            print(failure)
            return 1
    command = ["git", "ls-files", "-z"]
    result = subprocess.run(
        command,
        cwd=ROOT,
        capture_output=True,
        check=False,
    )
    if result.returncode:
        print("FAIL: 无法读取 Git 跟踪文件，请确认当前目录属于 Git 仓库。")
        return 1
    paths = [p for p in result.stdout.decode("utf-8").split("\0") if p]
    errors = violations(paths)
    if errors:
        print("\n".join(errors))
        return 1
    print(f"SCOPE_CHECK_PASS: {len(paths)} 个文件。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
