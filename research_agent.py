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

from cloud_run import LEARNINGS_PATH, _call_llm_json, format_channel_learnings, load_json, save_json  # noqa: E402

IDEAS_PATH = os.path.join(BASE_DIR, "viral_ideas.json")
COMPETITORS_PATH = os.path.join(BASE_DIR, "discovered_competitors.json")
USED_PATH = os.path.join(BASE_DIR, "used_topics.json")

SEED_CHANNELS = [
    "https://www.youtube.com/@greenbrorants/shorts",
    "https://www.youtube.com/@DpetrolOP/shorts",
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

    # Track ONLY Roblox-relevant high-performing channels automatically (ignore Bluey/LEGO/Netflix/etc.)
    skip_brands = ("bluey", "netflix", "angry birds", "inside edition", "lego", "cocomelon", "peppa")
    for v in all_videos:
        curl = v.get("channel_url")
        cname_low = str(v.get("channel") or "").lower()
        title_low = str(v.get("title") or "").lower()
        if any(b in cname_low for b in skip_brands):
            continue
        if not ("roblox" in cname_low or "blox" in cname_low or "roblox" in title_low or "in this town" in title_low or "in this world" in title_low):
            continue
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
    # Prioritize viral outliers (>= 10,000 views; 100K-1M+ at top)
    viral_only = [v for v in unique if v.get("views", 0) >= 10000]
    pool = viral_only if len(viral_only) >= 5 else unique

    # Best-effort single-video enrichment (exact duration in sec + top viewer comments)
    for v in pool[:5]:
        vid = v.get("id")
        if not vid:
            continue
        try:
            proc = subprocess.run(
                [
                    sys.executable, "-m", "yt_dlp",
                    "--dump-single-json", "--skip-download",
                    "--write-comments", "--extractor-args", "youtube:max_comments=3,all,0",
                    f"https://www.youtube.com/watch?v={vid}",
                ],
                capture_output=True, text=True, timeout=20,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                meta = json.loads(proc.stdout)
                if meta.get("duration"):
                    v["duration"] = int(meta["duration"])
                if meta.get("view_count"):
                    v["views"] = int(meta["view_count"])
                cmts = [
                    str(c.get("text") or "").replace("\n", " ").strip()[:80]
                    for c in (meta.get("comments") or [])[:3]
                    if c.get("text")
                ]
                if cmts:
                    v["top_comments"] = cmts
        except Exception:
            pass
    return pool[:30]


def synthesize_viral_ideas(top_videos, existing_ideas, used_topics):
    """Use Gemini/Groq to reverse-engineer viral hooks and write original Bloxtown briefs."""
    unused_titles = [i.get("title", "") for i in existing_ideas if not i.get("used")]
    avoid_list = "\n".join(f"- {t}" for t in (used_topics[-25:] + unused_titles[-20:]) if t)
    def _fmt_vid(v):
        dur_s = f"{int(v['duration'])}s" if v.get("duration") else "?s"
        tier = "1M+ VIRAL" if v["views"] >= 1000000 else ("100K+ HIT" if v["views"] >= 100000 else "10K+")
        cmt_txt = f" | Top comments: {v['top_comments']}" if v.get("top_comments") else ""
        return f"- [{v['views']:,} views ({tier}) | {dur_s} | {v['channel']}] {v['title']}{cmt_txt}"

    sample_lines = "\n".join(_fmt_vid(v) for v in top_videos[:20])
    if not sample_lines:
        sample_lines = "- [No live scrape results — generate fresh viral Roblox weird-rule / loophole / high-stakes Shorts]"
    learnings_block = format_channel_learnings(load_json(LEARNINGS_PATH, {}))

    prompt = f"""You are a YouTube Shorts Viral Strategist for a 3D Roblox-style comedy channel (`Bloxtown Story Maker`).

LIVE COMPETITOR VIRAL SHORTS (filtered 10,000+ to 1M+ views, with exact duration & viewer comments):
{sample_lines}{learnings_block}

DO NOT REPEAT THESE ALREADY QUEUED / USED CONCEPTS:
{avoid_list}

TASK:
1. Analyze WHY the top 100K-1M+ competitor titles, durations, and viewer comments above got massive views (curiosity gap, high-stakes survival rule, movie-recap tension, betrayal, clever loophole, instant karma).
2. Generate 6 **100% ORIGINAL** **Movie-Explain / High-Stakes Thriller, Sci-Fi, Survival & Mystery** Roblox story briefs (think *In Time*, *Squid Game*, *The Purge*, *Escape Room*, *A Quiet Place*, *Death Note* — NEVER boring silly pranks like sneezing, tripping, spilling soda, or chewing gum!).
3. Set `"target_sec"` (between 36 and 44) per idea so the mini-movie feels gripping, complete, and dramatic — NOT rushed!
4. Make `"title"` a super catchy Movie-Explain curiosity-gap title (4-7 words + 1 emoji + `#Shorts`, e.g. `"He Had 10 Seconds Left To Live ⏳ #Shorts"`).
5. Each brief MUST work in our 3D engine (custom bespoke 3D movie set + `school_hall`, `mall`, `police_station`, `jail`, `rooftop`, `park`; hand props: `phone`, `camera`, `homework`, `pizza_slice`, `cookie`, `soda`).

Return ONLY valid JSON:
{{
  "patterns_found": ["1-sentence pattern 1", "1-sentence pattern 2"],
  "ideas": [
    {{
      "title": "Catchy 4-6 word curiosity title 😱 #Shorts",
      "target_sec": 36,
      "hook": "<= 8 word scroll-stopping Beat 0 opening line",
      "concept": "1-2 sentence plot with Rule-of-3 escalation",
      "twist": "1 sentence ironic/karma ending that loops back",
      "inspired_by_pattern": "why this hook & duration wins"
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
        try:
            t_sec = int(idea.get("target_sec") or 36)
        except Exception:
            t_sec = 36
        t_sec = max(28, min(45, t_sec))
        existing_ideas.append({
            "title": title,
            "target_sec": t_sec,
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
