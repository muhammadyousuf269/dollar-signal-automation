"""Confirm the live YouTube thumbnail matches the generated file.

Shorts are special: YouTube composites the uploaded image's 9:16 centre crop onto the
16:9 maxres canvas, so compare the centre column for those instead of the whole frame.
"""
import io
import sys
import urllib.request

from PIL import Image, ImageChops, ImageStat

sys.path.insert(0, r"C:\Users\ALI COMPUTERS\.gemini\antigravity\scratch\youtube_automation")
from youtube_upload import get_authenticated_service

BASE = r"C:\Users\ALI COMPUTERS\.gemini\antigravity\scratch\youtube_automation\thumbnails"
JOBS = [
    ("AgEJKsLVGqY", rf"{BASE}\dollarsignal-long-001.jpg", False),
    ("Tk1ixSAiJPQ", rf"{BASE}\dollarsignal-short-001.jpg", True),
]


def mean_diff(a, b):
    return sum(ImageStat.Stat(ImageChops.difference(a, b)).mean) / 3


yt = get_authenticated_service()
items = yt.videos().list(part="snippet", id=",".join(j[0] for j in JOBS)).execute()["items"]
by_id = {i["id"]: i for i in items}

for vid, path, is_short in JOBS:
    th = by_id[vid]["snippet"]["thumbnails"]
    url = th["maxres"]["url"]
    data = urllib.request.urlopen(
        urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=60
    ).read()
    remote = Image.open(io.BytesIO(data)).convert("RGB")
    mine = Image.open(path).convert("RGB")

    if is_short:
        crop = mine.crop((437, 0, 842, 720))
        remote = remote.crop((437, 0, 842, 720))
        target = crop
        where = "9:16 centre column"
    else:
        remote = remote.resize(mine.size, Image.LANCZOS)
        target = mine
        where = "full frame"

    d = mean_diff(remote, target)
    print(f"{vid}: {where} diff {d:.2f} -> {'MATCH' if d < 8 else 'CHECK'}")
