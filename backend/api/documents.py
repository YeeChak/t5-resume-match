from fastapi import HTTPException, UploadFile

from backend.modules.resume.upload import (
    UploadError,
    extract_text,
    upload_limit,
    validate_file_type,
)


def read_document(file: UploadFile, *, job: bool = False) -> str:
    """Bound reads even when a multipart client omits the size."""
    message = (
        "文件过大，请缩小后重试。" if job else "文件过大，请缩小文件后重试，或直接粘贴简历文本。"
    )
    try:
        suffix = validate_file_type(file.filename, file.content_type)
        limit = upload_limit()
        if file.size is not None and file.size > limit:
            raise UploadError(message, 413)
        data = file.file.read(limit + 1)
        if len(data) > limit:
            raise UploadError(message, 413)
        return extract_text(data, suffix)
    except UploadError as exc:
        detail = str(exc).replace("简历", "岗位") if job else str(exc)
        raise HTTPException(exc.status_code, detail) from None
    finally:
        file.file.close()
