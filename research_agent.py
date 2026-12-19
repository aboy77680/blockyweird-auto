"""Autonomous 24/7 Competitor Research Agent for Bloxtown Story Shorts.

Runs every 6 hours via GitHub Actions:
1. Self-discovers trending Roblox/blocky Shorts via yt-dlp YouTube search queries
   + refreshes top previously discovered competitor channels (zero API quota).
2. Ranks top viral outlier Shorts by view count & extracts winning hooks/twists.
3. Uses Gemini/Groq (_call_llm_json) to synthesize original, high-retention
   Bloxtown story briefs into `viral_ideas.json` for `cloud_run.py`.
"""
import json
import os
import random
import subprocess
import sys
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, BASE_DIR)

from cloud_run import _call_llm_json, load_json, save_json  # noqa: E402

IDEAS_PATH = os.path.join(BASE_DIR, "viral_ideas.json")
COMPETITORS_PATH = os.path.join(BASE_DIR, "discovered_competitors.json")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")

SEED_CHANNELS = [
    "https://www.youtube.com/@GeloStories98/shorts",
    "https://www.youtube.com/@KipAndTheo/shorts",
    "https://www.youtube.com/@RubyCuteRoblox/shorts",
    "https://www.youtube.com/channel/UCH3tk5ebwYGWsmWI-B9dOhw/shorts",
    "https://www.youtube.com/@ghs707x/shorts",
]

SEARCH_QUERIES = [
    "https://www.youtube.com/hashtag/inthistown/shorts",
    "https://www.youtube.com/hashtag/robloxstory/shorts",
    "https://www.youtube.com/hashtag/robloxshorts/shorts",
    "https://www.youtube.com/hashtag/robloxanimation/shorts",
    "https://www.youtube.com/results?search_query=Custerk+Blox&sp=EgIYAQ%3D%3D",
    "https://www.youtube.com/results?search_query=Bloxolox+Roblox&sp=EgIYAQ%3D%3D",
    "https://www.youtube.com/results?search_query=robloxtown777&sp=EgIYAQ%3D%3D",
    "https://www.youtube.com/results?search_query=In+Town+Stories+Roblox&sp=EgIYAQ%3D%3D",
    "https://www.youtube.com/results?search_query=InthisbloxYT&sp=EgIYAQ%3D%3D",
    "https://www.youtube.com/results?search_query=2bigg+Roblox+animation&sp=EgIYAQ%3D%3D",
    "https://www.youtube.com/results?search_query=Kyee+Roblox+animation&sp=EgIYAQ%3D%3D",
    "https://www.youtube.com/results?search_query=Koozo+Roblox+animation&sp=EgIYAQ%3D%3D",
    "https://www.youtube.com/results?search_query=Roblox+Barry&sp=EgIYAQ%3D%3D",
]


def _ytdlp_flat(target, timeout=45, limit=18):
    """Fetch flat JSON metadata from YouTube hashtag/search/channel /shorts without API quota."""
    cmd = [
        sys.executable, "-m", "yt_dlp",
        "--flat-playlist",
        "--playlist-end", str(limit),
        "--dump-json",
        "--no-warnings",
        "--ignore-errors",
        target,
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except Exception as exc:
        print(f"yt-dlp error for {target}: {exc}", flush=True)
        return []
    items = []
    for line in (proc.stdout or "").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except Exception:
            continue
        title = str(obj.get("title") or "").strip()
        if not title:
            continue
        if obj.get("is_live"):
            continue
        dur = obj.get("duration") or 0
        # Keep Shorts-length videos (<= 180s) or hashtag-shorts entries (duration=None)
        if dur and dur > 180:
            continue
        views = int(obj.get("view_count") or 0)
        ch = str(obj.get("channel") or obj.get("uploader") or "").strip()
        ch_url = str(obj.get("channel_url") or obj.get("uploader_url") or "").strip()
        vid_id = str(obj.get("id") or "").strip()
        items.append({
            "id": vid_id,
            "title": title,
            "views": views,
            "duration": dur,
            "channel": ch,
            "channel_url": ch_url,
        })
    return items


def discover_and_scrape():
    """Rotate seed channels + search queries + check top discovered competitor channels."""
    queries = random.sample(SEED_CHANNELS, k=min(2, len(SEED_CHANNELS))) + random.sample(SEARCH_QUERIES, k=min(3, len(SEARCH_QUERIES)))
    all_videos = []
    for q in queries:
        print(f"Scanning: {q}", flush=True)
        all_videos.extend(_ytdlp_flat(q, limit=15))

    comp_db = load_json(COMPETITORS_PATH, {})
    if not isinstance(comp_db, dict):
        comp_db = {}

    # Track high-performing channels automatically
    for v in all_videos:
        curl = v.get("channel_url")
        if curl and v.get("views", 0) >= 10000:
            prev = comp_db.get(curl, {})
            comp_db[curl] = {
                "name": v.get("channel") or prev.get("name") or "Unknown",
                "best_views": max(v.get("views", 0), int(prev.get("best_views", 0))),
                "last_seen": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            }

    # Also sample up to 3 top discovered competitor channels' /shorts feeds
    top_channels = sorted(
        comp_db.items(),
        key=lambda kv: int(kv[1].get("best_views", 0)),
        reverse=True,
    )[:8]
    if top_channels:
        for curl, info in random.sample(top_channels, k=min(3, len(top_channels))):
            shorts_url = curl.rstrip("/") + "/shorts"
            print(f"Scanning competitor channel: {info.get('name')} ({shorts_url})", flush=True)
            all_videos.extend(_ytdlp_flat(shorts_url, limit=12))

    # Keep top 40 unique competitors by best_views
    pruned_comp = dict(
        sorted(comp_db.items(), key=lambda kv: int(kv[1].get("best_views", 0)), reverse=True)[:40]
    )
    save_json(COMPETITORS_PATH, pruned_comp)

    # Deduplicate videos by id/title and sort by views descending
    seen = set()
    unique = []
    for v in sorted(all_videos, key=lambda x: x.get("views", 0), reverse=True):
        key = v.get("id") or v.get("title", "").lower()
        if key in seen:
            continue
        seen.add(key)
        unique.append(v)
    return unique[:30]


def synthesize_viral_ideas(top_videos, existing_ideas, used_topics):
    """Use Gemini/Groq to reverse-engineer viral hooks and write original Bloxtown briefs."""
    unused_titles = [i.get("title", "") for i in existing_ideas if not i.get("used")]
    avoid_list = "\n".join(f"- {t}" for t in (used_topics[-25:] + unused_titles[-20:]) if t)
    sample_lines = "\n".join(
        f"- [{v['views']:,} views | {v['channel']}] {v['title']}"
        for v in top_videos[:20]
    )
    if not sample_lines:
        sample_lines = "- [No live scrape results — generate fresh viral Roblox weird-rule / loophole / high-stakes Shorts]"

    prompt = f"""You are a YouTube Shorts Viral Strategist for a 3D Roblox-style comedy channel (`Bloxtown Story Maker`).

LIVE COMPETITOR SHORTS DATA (sorted by views):
{sample_lines}

DO NOT REPEAT THESE ALREADY QUEUED / USED CONCEPTS:
{avoid_list}

TASK:
1. Analyze WHY the top competitor titles/concepts above got massive views (curiosity gap, absurd rule, instant karma, loophole, high-stakes bet).
2. Generate 6 **100% ORIGINAL** viral Short story briefs inspired by those winning patterns (NEVER copy titles verbatim, NEVER start with "In This Town").
3. Each brief MUST work in our 3D engine (sets: `school_front`, `school_hall`, `cafeteria`, `playground`, `park`, `beach`, `mall`, `police_station`, `jail`, `doctor_office`, `dining_room`, `bedroom`, `driveway`; hand props: `phone`, `pizza_slice`, `homework`, `cookie`, `soda`, `soccer_ball`, `camera`) and fit a tight **22-28 second** pacing!

Return ONLY valid JSON:
{{
  "patterns_found": ["1-sentence pattern 1", "1-sentence pattern 2"],
  "ideas": [
    {{
      "title": "Catchy 4-6 word title with 1 emoji #Shorts",
      "hook": "<= 8 word scroll-stopping Beat 0 opening line",
      "concept": "1-2 sentence plot with Rule-of-3 escalation",
      "twist": "1 sentence ironic/karma ending that loops back",
      "inspired_by_pattern": "why this hook pattern wins"
    }}
  ]
}}"""
    res = _call_llm_json(prompt, temperature=0.85, max_tokens=2400)
    return res if isinstance(res, dict) else {}


def main():
    print("=== Bloxtown 24/7 Autonomous Competitor Research Agent ===", flush=True)
    top_videos = discover_and_scrape()
    print(f"Scraped {len(top_videos)} top competitor Shorts.", flush=True)

    existing_ideas = load_json(IDEAS_PATH, [])
    if not isinstance(existing_ideas, list):
        existing_ideas = []
    used_topics = load_json(USED_PATH, [])
    if not isinstance(used_topics, list):
        used_topics = []

    res = synthesize_viral_ideas(top_videos, existing_ideas, used_topics)
    new_ideas = res.get("ideas") if isinstance(res.get("ideas"), list) else []
    patterns = res.get("patterns_found") if isinstance(res.get("patterns_found"), list) else []
    if patterns:
        print("Winning patterns:", " | ".join(str(p) for p in patterns[:3]), flush=True)

    known_titles = {str(x.get("title", "")).lower() for x in existing_ideas} | {str(t).lower() for t in used_topics}
    added = 0
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for idea in new_ideas:
        if not isinstance(idea, dict):
            continue
        title = str(idea.get("title") or "").strip()[:80]
        hook = str(idea.get("hook") or "").strip()[:120]
        concept = str(idea.get("concept") or "").strip()[:300]
        twist = str(idea.get("twist") or "").strip()[:220]
        if not title or not hook or not concept or title.lower() in known_titles:
            continue
        existing_ideas.append({
            "title": title,
            "hook": hook,
            "concept": concept,
            "twist": twist,
            "inspired_by_pattern": str(idea.get("inspired_by_pattern") or "")[:180],
            "added_at": now_iso,
            "used": False,
        })
        known_titles.add(title.lower())
        added += 1

    # Keep all unused ideas (up to 30) + last 20 used ideas
    unused = [x for x in existing_ideas if not x.get("used")][-30:]
    used = [x for x in existing_ideas if x.get("used")][-20:]
    save_json(IDEAS_PATH, used + unused)
    print(f"Added {added} fresh viral ideas. Unused queue size: {len(unused)}", flush=True)


if __name__ == "__main__":
    main()
