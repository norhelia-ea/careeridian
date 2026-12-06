"""Profile photos for REGISTERED users. Stored outside the synthetic portraits, never in Git.

Safety: file names are derived only from a validated user id (u-<10 hex>), never from client input; content is decoded and
re-encoded with Pillow (so metadata/EXIF is dropped and corrupt or disguised files are rejected); size and pixel limits apply.
"""
import io
import os
import re
import tempfile
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

HERE = Path(__file__).parent
MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 40_000_000  # decompression-bomb guard
MAX_SIDE = 640
ALLOWED = {"JPEG", "PNG", "WEBP"}
ID_RE = re.compile(r"^u-[0-9a-f]{10}$")
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


class PhotoError(Exception):
    def __init__(self, msg: str, status: int = 422):
        super().__init__(msg)
        self.status = status


def photo_dir() -> Path:
    d = Path(os.environ.get("CIRCL_PHOTO_DIR", str(HERE / "uploads" / "profile-photos")))
    d.mkdir(parents=True, exist_ok=True)
    return d


def photo_path(user_id: str) -> Path:
    if not ID_RE.match(user_id):
        raise PhotoError("invalid user id", 400)
    return photo_dir() / f"{user_id}.jpg"


def process(data: bytes) -> bytes:
    if not data:
        raise PhotoError("Empty file")
    if len(data) > MAX_BYTES:
        raise PhotoError("Photo too large (max 5 MB)", 413)
    try:
        with Image.open(io.BytesIO(data)) as probe:
            fmt = probe.format
            if probe.width * probe.height > MAX_PIXELS:
                raise PhotoError("Image dimensions too large")
            probe.verify()
        if fmt not in ALLOWED:
            raise PhotoError("Only JPG, PNG or WebP images are accepted", 415)
        with Image.open(io.BytesIO(data)) as im:
            im.load()
            im = ImageOps.exif_transpose(im)
            if im.width < 64 or im.height < 64:
                raise PhotoError("Image is too small (min 64x64)")
            if im.mode in ("RGBA", "LA", "P"):
                im = im.convert("RGBA")
                bg = Image.new("RGB", im.size, (255, 255, 255))
                bg.paste(im, mask=im.split()[-1])
                im = bg
            else:
                im = im.convert("RGB")
            im.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)  # only ever downsizes
            out = io.BytesIO()
            im.save(out, "JPEG", quality=85, optimize=True, progressive=True)  # no exif/icc passed -> metadata stripped
            return out.getvalue()
    except PhotoError:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise PhotoError("Invalid or corrupted image")


def save_photo(user_id: str, data: bytes) -> None:
    jpg = process(data)
    dest = photo_path(user_id)
    fd, tmp = tempfile.mkstemp(dir=dest.parent, suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(jpg)
        os.replace(tmp, dest)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def delete_photo(user_id: str) -> None:
    try:
        photo_path(user_id).unlink()
    except FileNotFoundError:
        pass
