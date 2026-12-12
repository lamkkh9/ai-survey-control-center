"""Resolve SPA files without allowing traversal outside the build directory."""
from pathlib import Path
from fastapi import HTTPException


def resolve_static_file(directory, requested):
    root = Path(directory).resolve()
    # Reject Windows separators on every host, including Linux deployments.
    if "\\" in requested or "\x00" in requested:
        raise HTTPException(404, "Không tìm thấy tài nguyên")
    try:
        candidate = (root / requested).resolve()
        candidate.relative_to(root)
    except (ValueError, OSError):
        raise HTTPException(404, "Không tìm thấy tài nguyên") from None
    return candidate
