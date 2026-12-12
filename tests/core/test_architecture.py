"""Run the same dependency contracts under local pytest and the CI matrix."""

import shutil
import subprocess
import sysconfig
from pathlib import Path


def test_backend_import_contracts():
    root = Path(__file__).resolve().parents[2]
    command = shutil.which("lint-imports", path=sysconfig.get_path("scripts"))
    assert command, "Install the locked development dependencies with uv sync --locked"
    subprocess.run([command, "--no-cache"], cwd=root, check=True)
