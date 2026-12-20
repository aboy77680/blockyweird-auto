import os
import json
import sys
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from google.auth.transport.requests import Request
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CLIENT_SECRETS = os.path.join(BASE_DIR, "client_secrets.json")
TOKEN_FILE = os.path.join(BASE_DIR, "token.json")


def get_authenticated_service():
    creds = None
    if os.path.exists(TOKEN_FILE):
        creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            if not os.path.exists(CLIENT_SECRETS):
                raise FileNotFoundError(
                    f"Missing {CLIENT_SECRETS}. Download OAuth Desktop client JSON from Google Cloud Console."
                )
            flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRETS, SCOPES)
            creds = flow.run_local_server(port=0)
        with open(TOKEN_FILE, "w", encoding="utf-8") as f:
            f.write(creds.to_json())
    return build("youtube", "v3", credentials=creds)


def upload_video(video_path, title, description, tags, category_id="24", privacy="private", publish_at=None, thumbnail_path=None):
    youtube = get_authenticated_service()
    status = {
        "privacyStatus": privacy,
        "selfDeclaredMadeForKids": False,
        "containsSyntheticMedia": True,
    }
    if publish_at and privacy == "private":
        status["publishAt"] = publish_at

    body = {
        "snippet": {
            "title": title[:100],
            "description": description,
            "tags": tags,
            "categoryId": category_id,
            "defaultLanguage": "en-US",
            "defaultAudioLanguage": "en-US",
        },
        "status": status,
    }

    media = MediaFileUpload(video_path, chunksize=-1, resumable=True, mimetype="video/mp4")
    request = youtube.videos().insert(part="snippet,status", body=body, media_body=media)

    response = None
    while response is None:
        status_chunk, response = request.next_chunk()
        if status_chunk:
            print(f"Upload progress: {int(status_chunk.progress() * 100)}%")

    video_id = response.get("id")
    print(f"Uploaded! Video ID: {video_id} -> https://youtube.com/shorts/{video_id}")
    if thumbnail_path and os.path.exists(thumbnail_path):
        try:
            mime = "image/png" if thumbnail_path.lower().endswith(".png") else "image/jpeg"
            youtube.thumbnails().set(
                videoId=video_id,
                media_body=MediaFileUpload(thumbnail_path, mimetype=mime),
            ).execute()
            print(f"Custom thumbnail uploaded for {video_id}!", flush=True)
        except Exception as exc:
            print(f"Thumbnail upload warning (non-fatal): {exc}", flush=True)
    # Best-effort engagement comment (succeeds if token includes youtube.force-ssl scope)
    try:
        youtube.commentThreads().insert(
            part="snippet",
            body={
                "snippet": {
                    "videoId": video_id,
                    "topLevelComment": {
                        "snippet": {
                            "textOriginal": "Which twist shocked you the most? Comment below! 👇🔥"
                        }
                    },
                }
            },
        ).execute()
        print(f"Engagement comment posted on {video_id}!", flush=True)
    except Exception as exc:
        print(f"Auto-comment skipped (scope/permission non-fatal): {exc}", flush=True)
    return video_id


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "--auth":
        get_authenticated_service()
        print("YouTube OAuth authentication saved to token.json!")
    else:
        print("Usage: python upload_youtube.py --auth")
