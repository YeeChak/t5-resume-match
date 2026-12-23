"""Build a portable ZIP, verify the extracted artifact, then emit its checksum."""

import hashlib
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from scripts.verify_windows import verify


def package(folder: Path):
    root = folder.resolve()
    if not (root / "Vitae.exe").is_file():
        raise ValueError("Build Vitae first")
    files = []
    for path in sorted(root.rglob("*")):
        if path.is_symlink() or not path.resolve().is_relative_to(root):
            raise ValueError("Linked release content")
        if not path.is_file():
            continue
        rel = path.relative_to(root)
        if rel.as_posix() == ".env.example" and path.read_bytes().strip() != b"DEEPSEEK_API_KEY=":
            raise ValueError("The example configuration must contain an empty key only")
        if (
            rel.parts[0] not in {"_internal", "Vitae.exe", ".env.example", "使用说明.txt"}
            or path.name.casefold() in {".env", "ai-settings.json"}
            or path.suffix.lower() in {".sqlite", ".db", ".sqlite3", ".db-wal", ".db-shm"}
        ):
            raise ValueError(f"Unexpected release content: {rel}")
        files.append(path)
    archive = root.parent / "Vitae-windows-x64.zip"
    with tempfile.TemporaryDirectory(dir=root.parent) as temp:
        staged = Path(temp) / archive.name
        with ZipFile(staged, "w", ZIP_DEFLATED) as package_file:
            for path in files:
                package_file.write(path, Path("Vitae") / path.relative_to(root))
        with ZipFile(staged) as package_file:
            package_file.extractall(temp)
        verify(Path(temp) / "Vitae")
        with staged.open("rb") as source:
            checksum = hashlib.file_digest(source, "sha256").hexdigest()
        staged.replace(archive)
        archive.with_suffix(".zip.sha256").write_text(
            f"{checksum}  {archive.name}\n", encoding="ascii"
        )
        print(checksum, archive)


if __name__ == "__main__":
    package(Path("dist/Vitae"))
