import json, os, sys

ROOT = r"C:\Users\ALI COMPUTERS\.gemini\antigravity\scratch\youtube_automation"
sys.path.insert(0, ROOT)

from youtube_upload import upload_video

here = os.path.dirname(os.path.abspath(__file__))
meta = json.load(open(os.path.join(here, "youtube-meta.json"), encoding="utf-8"))
video = os.path.join(here, "..", "dollarsignal-long-001-loud.mp4")

result = upload_video(
    video_path=os.path.abspath(video),
    title=meta["title"],
    description=meta["description"],
    tags=meta["tags"],
    privacy_status="public",
)
print(json.dumps(result, indent=2))
json.dump(result, open(os.path.join(here, "upload-result.json"), "w", encoding="utf-8"), indent=2)
