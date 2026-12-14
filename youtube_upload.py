"""
DollarSignal YouTube Upload Script
Handles OAuth2 authentication and video upload to YouTube via Data API v3.
"""

import os
import sys
import json
import time
import httplib2
from pathlib import Path

# Paths
BASE_DIR = Path(__file__).parent
CLIENT_SECRET = BASE_DIR / "client_secret.json"
TOKEN_FILE = BASE_DIR / "token.json"
CHANNEL_CONFIG = BASE_DIR / "channel_config.json"

def get_authenticated_service():
    """Authenticate and return a YouTube API service object."""
    from google_auth_oauthlib.flow import InstalledAppFlow
    from google.oauth2.credentials import Credentials
    from google.auth.transport.requests import Request
    from googleapiclient.discovery import build

    SCOPES = [
        "https://www.googleapis.com/auth/youtube.upload",
        "https://www.googleapis.com/auth/youtube",
        "https://www.googleapis.com/auth/youtube.force-ssl"
    ]

    creds = None

    # CI / headless: accept OAuth as GitHub Secrets (no local files, no browser).
    #   YOUTUBE_TOKEN          = full token.json contents (incl. refresh_token)
    #   YOUTUBE_CLIENT_ID      = OAuth client id
    #   YOUTUBE_CLIENT_SECRET  = OAuth client secret
    token_json = os.environ.get("YOUTUBE_TOKEN", "").strip()
    env_client_id = os.environ.get("YOUTUBE_CLIENT_ID", "").strip()
    env_client_secret = os.environ.get("YOUTUBE_CLIENT_SECRET", "").strip()
    headless = bool(token_json) or (env_client_id and env_client_secret)

    if token_json:
        try:
            info = json.loads(token_json)
            if env_client_id: info.setdefault("client_id", env_client_id)
            if env_client_secret: info.setdefault("client_secret", env_client_secret)
            creds = Credentials.from_authorized_user_info(info, SCOPES)
        except (ValueError, KeyError):
            creds = None
    elif TOKEN_FILE.exists():
        creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)

    # Refresh or get new credentials
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            try:
                creds.refresh(Request())
            except Exception as e:
                # The usual cause: the OAuth app is in "Testing", so Google
                # expires the refresh token 7 days after consent.
                raise RuntimeError(
                    "YouTube auth failed: the refresh token in YOUTUBE_TOKEN is expired "
                    "or revoked (" + str(e) + "). Fix: set the OAuth app to \"In production\" "
                    "in Google Cloud console -> OAuth consent screen, mint a new token with "
                    "`python scripts/mint-token.py`, then run "
                    "`gh secret set YOUTUBE_TOKEN < token.json`."
                ) from e
        elif headless:
            raise RuntimeError(
                "Headless/CI auth: no valid credentials. Provide YOUTUBE_TOKEN (full token.json "
                "with refresh_token) plus YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET; local "
                "browser OAuth cannot run on CI."
            )
        else:
            flow = InstalledAppFlow.from_client_secrets_file(str(CLIENT_SECRET), SCOPES)
            creds = flow.run_local_server(port=8090, open_browser=True)

        # Save token for future use (skip on read-only CI filesystems is fine)
        try:
            with open(TOKEN_FILE, "w") as f:
                f.write(creds.to_json())
        except OSError:
            pass

    return build("youtube", "v3", credentials=creds)


def upload_video(
    video_path: str,
    title: str,
    description: str,
    tags: list,
    category_id: str = "22",
    privacy_status: str = "public",
    made_for_kids: bool = False,
    thumbnail_path: str = None,
    default_language: str = "en"
):
    """Upload a video to YouTube and return the video ID."""
    from googleapiclient.http import MediaFileUpload
    from googleapiclient.errors import HttpError

    youtube = get_authenticated_service()

    body = {
        "snippet": {
            "title": title,
            "description": description,
            "tags": tags,
            "categoryId": category_id,
            "defaultLanguage": default_language,
            "defaultAudioLanguage": default_language
        },
        "status": {
            "privacyStatus": privacy_status,
            "selfDeclaredMadeForKids": made_for_kids,
            "embeddable": True,
            "publicStatsViewable": True
        }
    }

    # For Shorts, add #Shorts to the title if not present
    video_file = Path(video_path)

    media = MediaFileUpload(
        str(video_file),
        mimetype="video/mp4",
        resumable=True,
        chunksize=1024 * 1024 * 10  # 10MB chunks
    )

    print(f"Uploading: {title}")
    print(f"Privacy: {privacy_status}")
    print(f"File: {video_path}")

    try:
        request = youtube.videos().insert(
            part="snippet,status",
            body=body,
            media_body=media
        )

        response = None
        while response is None:
            status, response = request.next_chunk()
            if status:
                print(f"Upload progress: {int(status.progress() * 100)}%")

        video_id = response["id"]
        video_url = f"https://www.youtube.com/watch?v={video_id}"
        print(f"Upload complete! Video ID: {video_id}")
        print(f"URL: {video_url}")

        # Set thumbnail if provided
        if thumbnail_path and Path(thumbnail_path).exists():
            try:
                youtube.thumbnails().set(
                    videoId=video_id,
                    media_body=MediaFileUpload(thumbnail_path, mimetype="image/png")
                ).execute()
                print(f"Thumbnail set successfully.")
            except HttpError as e:
                print(f"Warning: Could not set thumbnail (channel may need verification): {e}")

        return {
            "success": True,
            "video_id": video_id,
            "url": video_url,
            "title": title,
            "privacy": privacy_status
        }

    except HttpError as e:
        error_msg = str(e)
        print(f"Upload failed: {error_msg}")
        return {
            "success": False,
            "error": error_msg
        }


def add_comment(video_id: str, comment_text: str):
    """Add a pinned comment to a video."""
    from googleapiclient.errors import HttpError

    youtube = get_authenticated_service()

    try:
        # Insert comment
        result = youtube.commentThreads().insert(
            part="snippet",
            body={
                "snippet": {
                    "videoId": video_id,
                    "topLevelComment": {
                        "snippet": {
                            "textOriginal": comment_text
                        }
                    }
                }
            }
        ).execute()

        comment_id = result["snippet"]["topLevelComment"]["id"]
        print(f"Comment posted: {comment_id}")
        return {"success": True, "comment_id": comment_id}

    except HttpError as e:
        print(f"Comment failed: {e}")
        return {"success": False, "error": str(e)}


def set_thumbnail(video_id: str, image_path: str):
    """Upload a custom thumbnail (JPEG/PNG, max 2 MB, 1280x720 recommended)."""
    from googleapiclient.errors import HttpError
    from googleapiclient.http import MediaFileUpload

    path = Path(image_path)
    if not path.exists():
        return {"success": False, "error": f"Thumbnail not found: {image_path}"}

    size_mb = path.stat().st_size / (1024 * 1024)
    if size_mb > 2:
        return {"success": False, "error": f"Thumbnail is {size_mb:.2f} MB; YouTube allows 2 MB"}

    youtube = get_authenticated_service()

    try:
        youtube.thumbnails().set(
            videoId=video_id,
            media_body=MediaFileUpload(str(path), mimetype="image/jpeg" if path.suffix.lower() in (".jpg", ".jpeg") else "image/png"),
        ).execute()
        url = f"https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg"
        print(f"Thumbnail set for {video_id}: {url}")
        return {"success": True, "video_id": video_id, "thumbnail_url": url}

    except HttpError as e:
        print(f"Thumbnail upload failed: {e}")
        return {"success": False, "error": str(e)}


def get_channel_info():
    """Get basic channel info to verify connection."""
    from googleapiclient.errors import HttpError

    youtube = get_authenticated_service()

    try:
        result = youtube.channels().list(
            part="snippet,statistics",
            mine=True
        ).execute()

        if result["items"]:
            channel = result["items"][0]
            info = {
                "success": True,
                "channel_id": channel["id"],
                "title": channel["snippet"]["title"],
                "subscribers": channel["statistics"].get("subscriberCount", "hidden"),
                "videos": channel["statistics"]["videoCount"],
                "views": channel["statistics"]["viewCount"]
            }
            print(f"Connected to: {info['title']}")
            print(f"Subscribers: {info['subscribers']}")
            print(f"Total Videos: {info['videos']}")
            return info
        else:
            return {"success": False, "error": "No channel found for this account"}

    except HttpError as e:
        return {"success": False, "error": str(e)}


def check_auth() -> int:
    """Preflight: confirm the token works before any upload starts.

    Exits 0 when the token can list the channel, so the CI upload job stops
    once with one clear message instead of one traceback per video.
    """
    try:
        youtube = get_authenticated_service()
        result = youtube.channels().list(part="snippet", mine=True).execute()
        if not result.get("items"):
            print("::error::YouTube auth check failed: the token works but this account has no channel.")
            return 1
        print(f"auth OK: {result['items'][0]['snippet']['title']}")
        return 0
    except Exception as e:
        lines = [l for l in str(e).splitlines() if l.strip()]
        first = lines[0] if lines else str(e)
        print("::error::YouTube auth check failed: " + first)
        # get_authenticated_service already explains the fix; do not repeat it.
        if "mint-token.py" not in first:
            print(
                "Fix: set the OAuth app to In production (Google Cloud console -> "
                "OAuth consent screen -> Audience), then run `python scripts/mint-token.py` "
                "and `gh secret set YOUTUBE_TOKEN < token.json`."
            )
        return 1


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage:")
        print("  python youtube_upload.py auth        - Authenticate with YouTube")
        print("  python youtube_upload.py check       - Verify the token (no upload)")
        print("  python youtube_upload.py info        - Get channel info")
        print("  python youtube_upload.py upload <video_path> <title> <description> [tags]")
        print("  python youtube_upload.py thumbnail <video_id> <image_path>")
        sys.exit(1)

    command = sys.argv[1]

    if command == "auth":
        print("Starting YouTube authentication...")
        service = get_authenticated_service()
        print("Authentication successful! Token saved.")
        info = get_channel_info()
        if info["success"]:
            print(json.dumps(info, indent=2))
        else:
            print(f"Warning: {info['error']}")

    elif command == "check":
        sys.exit(check_auth())

    elif command == "info":
        info = get_channel_info()
        print(json.dumps(info, indent=2))

    elif command == "upload":
        if len(sys.argv) < 5:
            print("Usage: python youtube_upload.py upload <video_path> <title> <description> [tags_comma_separated]")
            sys.exit(1)

        video_path = sys.argv[2]
        title = sys.argv[3]
        description = sys.argv[4]
        tags = sys.argv[5].split(",") if len(sys.argv) > 5 else []

        result = upload_video(
            video_path=video_path,
            title=title,
            description=description,
            tags=tags
        )
        print(json.dumps(result, indent=2))
        if not result.get("success"):
            sys.exit(1)

    elif command == "thumbnail":
        if len(sys.argv) < 4:
            print("Usage: python youtube_upload.py thumbnail <video_id> <image_path>")
            sys.exit(1)
        result = set_thumbnail(sys.argv[2], sys.argv[3])
        print(json.dumps(result, indent=2))
        if not result["success"]:
            sys.exit(1)

    else:
        print(f"Unknown command: {command}")
        sys.exit(1)
