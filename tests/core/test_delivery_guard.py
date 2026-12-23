from hashlib import sha256
from zipfile import ZipFile

import pytest

from scripts import package_windows
from scripts.evaluate_agent import concordance


@pytest.mark.parametrize(
    "name",
    [
        ".env",
        ".env.example",
        ".runtime/ai-settings.json",
        "data/t5.db",
        "_internal/.ENV",
        "_internal/test.db-shm",
    ],
)
def test_reject_private_release_content(tmp_path, name):
    (tmp_path / "Vitae.exe").write_bytes(b"fixture")
    private = tmp_path / name
    private.parent.mkdir(exist_ok=True, parents=True)
    private.write_bytes(b"secret")
    with pytest.raises(ValueError):
        package_windows.package(tmp_path)


def test_archive_contains_no_smoke_state(tmp_path, monkeypatch):
    folder = tmp_path / "build"
    folder.mkdir()
    (folder / "Vitae.exe").write_bytes(b"fixture")

    def smoke(path):
        assert path != folder and (path / "Vitae.exe").read_bytes() == b"fixture"
        (path / ".env").write_bytes(b"disposable")

    monkeypatch.setattr(package_windows, "verify", smoke)
    package_windows.package(folder)
    archive = tmp_path / "Vitae-windows-x64.zip"
    with ZipFile(archive) as package:
        assert package.namelist() == ["Vitae/Vitae.exe"]
    assert (
        sha256(archive.read_bytes()).hexdigest()
        == archive.with_suffix(".zip.sha256").read_text().split()[0]
    )
    assert not (folder / ".env").exists()


def test_concordance_counts_only_different_grades_within_job():
    groups = {"a": [(1, 4), (1, 3), (2, 4)], "b": [(0, 80)]}
    assert concordance(groups) == {"comparisons": 2, "ties": 1, "agreement": 0.75}
    assert concordance({"a": [(0, (50, 1)), (1, (50, 0))]})["agreement"] == 0
