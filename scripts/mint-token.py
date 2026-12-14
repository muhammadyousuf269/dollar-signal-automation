"""Mint a fresh YouTube OAuth refresh token for the GitHub secret YOUTUBE_TOKEN.

Run this on your own computer (it opens a browser, so it cannot run on CI):

    python scripts/mint-token.py

It writes token.json in the repo root (gitignored) and prints nothing secret.
Then set the secret from that file:

    gh secret set YOUTUBE_TOKEN < token.json

Google expires the refresh token 7 days after you sign in when the OAuth app is
still in "Testing" (Google Cloud console -> APIs & Services -> OAuth consent
screen -> Audience). Publish the app to "In production" first, then mint the
token once, so this does not have to be redone every week.
"""

import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
CLIENT_SECRET = BASE_DIR / "client_secret.json"
TOKEN_FILE = BASE_DIR / "token.json"

SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube",
    "https://www.googleapis.com/auth/youtube.force-ssl",
]


def main():
    if not CLIENT_SECRET.exists():
        raise SystemExit(f"missing {CLIENT_SECRET}")

    from google_auth_oauthlib.flow import InstalledAppFlow

    flow = InstalledAppFlow.from_client_secrets_file(str(CLIENT_SECRET), SCOPES)
    # access_type=offline + prompt=consent guarantee a refresh_token is returned
    # even when this account authorised the app before.
    creds = flow.run_local_server(
        port=8090, open_browser=True, access_type="offline", prompt="consent"
    )

    if not creds.refresh_token:
        raise SystemExit("no refresh_token returned; re-run and accept the consent screen")

    info = json.loads(creds.to_json())
    info.setdefault("client_id", flow.client_config["client_id"])
    info.setdefault("client_secret", flow.client_config["client_secret"])

    TOKEN_FILE.write_text(json.dumps(info, indent=2), encoding="utf-8")
    print(f"wrote {TOKEN_FILE} (gitignored)")
    print("next: gh secret set YOUTUBE_TOKEN < token.json")
    print("check: gh workflow run 'Daily DollarSignal Publishing Pipeline'")


if __name__ == "__main__":
    main()
