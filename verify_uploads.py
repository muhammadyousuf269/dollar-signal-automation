import os
import sys

ROOT = r"C:\Users\ALI COMPUTERS\.gemini\antigravity\scratch\youtube_automation"
sys.path.insert(0, ROOT)

from youtube_upload import get_authenticated_service

youtube = get_authenticated_service()
ids = ["AgEJKsLVGqY", "Tk1ixSAiJPQ"]
resp = youtube.videos().list(part="snippet,status,processingDetails,contentDetails,statistics", id=",".join(ids)).execute()
for v in resp.get("items", []):
    st = v.get("status", {})
    pd = v.get("processingDetails", {})
    cd = v.get("contentDetails", {})
    print(v["id"])
    print("  title    :", v["snippet"]["title"])
    print("  privacy  :", st.get("privacyStatus"), "| upload:", st.get("uploadStatus"), "| madeForKids:", st.get("madeForKids"))
    print("  process  :", pd.get("processingStatus"), "| duration:", cd.get("duration"))
    print("  category :", v["snippet"].get("categoryId"))
