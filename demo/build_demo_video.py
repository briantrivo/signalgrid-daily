"""Build a polished 1920x1080 ~90s narrated Devpost demo video for SignalGrid Daily ($35K Reddit Game of the Day)."""

from __future__ import annotations

import asyncio
import http.server
import json
import socketserver
import subprocess
import threading
import time
from pathlib import Path

import edge_tts
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DEMO_DIR = ROOT / "demo"
FRAMES_DIR = DEMO_DIR / "frames"
AUDIO_DIR = DEMO_DIR / "audio"
OUTPUT_MP4 = DEMO_DIR / "signalgrid_demo_1080p.mp4"

VOICE = "en-US-AndrewNeural"
W, H = 1920, 1080

SCENES = [
    {
        "id": "01_hook",
        "tag": "01 / 05  •  REDDIT'S GAME OF THE DAY · SIGNALGRID DAILY",
        "title": "SignalGrid Daily: A Deterministic 60-Second Circuit Puzzle Built for Reddit",
        "subtitle": "Everyone in the subreddit plays the exact same seeded 5x5 UTC grid every single day.",
        "narration": (
            "Reddit communities love fast daily games they can solve in sixty seconds and brag about "
            "in the comments. Meet SignalGrid Daily — a tactile 5 by 5 tactical circuit puzzle built "
            "specifically for Reddit Devvit Web, where every player solves the exact same deterministic "
            "daily board."
        ),
    },
    {
        "id": "02_play",
        "tag": "02 / 05  •  TACTILE GAMEPLAY · KEYBOARD & WEBAUDIO SYNTH",
        "title": "Rotate Conduits via Click, Touch, or WASD/Arrows + Live WebAudio Feedback",
        "subtitle": "Connect INPUT to EXIT across BOOST nodes under the daily move par.",
        "narration": (
            "Players rotate signal conduits using mouse clicks, touch taps, or WASD and Arrow keys "
            "with instant triangle-wave audio feedback. Route the energized signal from Input on the "
            "left to Exit on the right while lighting up optional boost relays to maximize your daily score."
        ),
    },
    {
        "id": "03_archive",
        "tag": "03 / 05  •  ENDLESS REPLAYABILITY & DAILY STREAKS",
        "title": "Deterministic Daily Seeds, Past-Date Archive & Persistent Streak Tracking",
        "subtitle": "Devvit Redis subreddit leaderboard + browser streak persistence keep players returning.",
        "narration": (
            "Every UTC date hashes into a unique guaranteed-solvable board tested across thirty "
            "consecutive days. Players can jump back into any previous day's archive puzzle or practice "
            "mode, while Devvit Redis tracks daily streaks and ranks top solvers on the subreddit leaderboard."
        ),
    },
    {
        "id": "04_share",
        "tag": "04 / 05  •  SPOILER-FREE REDDIT COMMENT CARD",
        "title": "1-Click Emoji Grid Share for Comment Threads + Live Reddit Devvit Integration",
        "subtitle": "Deployed via Devvit CLI v0.15.6 on r/signalgrid_daily_dev — Reddit Community Ready.",
        "narration": (
            "Finished runs generate a compact spoiler-free emoji grid card ready to paste straight "
            "into Reddit comments, sparking friendly rivalry around move counts and par bonuses — "
            "already packaged and uploaded to Reddit's Devvit platform."
        ),
    },
    {
        "id": "05_outro",
        "tag": "05 / 05  •  OPEN SOURCE · 9 / 9 DETERMINISTIC TESTS PASSING",
        "title": "Play SignalGrid Daily Live on Reddit Devvit or Web Sandbox",
        "subtitle": "github.com/briantrivo/signalgrid-daily  •  developers.reddit.com/apps/signalgrid-daily",
        "narration": (
            "SignalGrid Daily ships with zero external runtime bloat, nine passing deterministic "
            "puzzle and Redis leaderboard tests, and an instant-loading Devvit Web bundle. "
            "Try it live at briantrivo.github.io/signalgrid-daily. Thank you for playing!"
        ),
    },
]


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    for p in (
        ["C:/Windows/Fonts/segoeuib.ttf", "C:/Windows/Fonts/arialbd.ttf"]
        if bold
        else ["C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/arial.ttf"]
    ):
        if Path(p).exists():
            return ImageFont.truetype(p, size=size)
    return ImageFont.load_default()


def start_static_server() -> tuple[socketserver.TCPServer, int]:
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT / "web"), **kwargs)
        def log_message(self, format, *args):
            pass

    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def capture_screenshots(base_url: str) -> dict[str, Path]:
    FRAMES_DIR.mkdir(parents=True, exist_ok=True)
    shots: dict[str, Path] = {}
    with sync_playwright() as p:
        browser = None
        for ch in ("chrome", "msedge", None):
            try:
                browser = p.chromium.launch(headless=True, **({"channel": ch} if ch else {}))
                break
            except Exception:
                continue
        if browser is None:
            raise RuntimeError("No Chromium/Chrome/Edge browser available.")
        page = browser.new_page(viewport={"width": 1280, "height": 860}, device_scale_factor=1.25)
        page.goto(base_url, wait_until="networkidle")
        page.wait_for_selector("#grid .tile", timeout=10000)
        page.wait_for_timeout(400)

        # Query deterministic solve steps for today's UTC puzzle from puzzle engine
        node_cmd = (
            'import("./src/dailyPuzzleEngine.mjs").then(m => {'
            'const d = new Date().toISOString().slice(0,10);'
            'const b = m.generateDailyBoard(d);'
            'const steps = [];'
            'for (let r=0; r<b.size; r++) for (let c=0; c<b.size; c++) {'
            'const cell = b.cells[r][c];'
            'if (cell.locked) continue;'
            'let k = 0; let cur = cell.mask;'
            'while (cur !== cell.solvedMask && k < 4) { cur = m.rotateMask(cur, 1); k++; }'
            'if (k > 0) steps.push({idx: r * b.size + c, clicks: k});'
            '}'
            'console.log(JSON.stringify(steps));'
            '})'
        )
        res = subprocess.run(["node", "-e", node_cmd], cwd=str(ROOT), capture_output=True, text=True, check=True)
        solve_steps = json.loads(res.stdout.strip().splitlines()[-1])

        p1 = FRAMES_DIR / "raw_01_hook.png"
        page.screenshot(path=str(p1))
        shots["01_hook"] = p1

        tiles = page.locator("#grid .tile")
        mid = max(1, len(solve_steps) // 2)
        for st in solve_steps[:mid]:
            for _ in range(st["clicks"]):
                tiles.nth(st["idx"]).click()
                page.wait_for_timeout(120)
        p2 = FRAMES_DIR / "raw_02_play.png"
        page.screenshot(path=str(p2))
        shots["02_play"] = p2

        # Finish remaining rotations up to solved board + capture Streak/Score state
        for st in solve_steps[mid:]:
            for _ in range(st["clicks"]):
                tiles.nth(st["idx"]).click()
                page.wait_for_timeout(90)
        page.wait_for_timeout(500)
        p3 = FRAMES_DIR / "raw_03_archive.png"
        page.screenshot(path=str(p3))
        shots["03_archive"] = p3

        # Trigger Copy Reddit Share Card and scroll cleanly to spotlight share preview
        share_btn = page.locator("#shareBtn")
        if share_btn.is_enabled():
            share_btn.click()
            page.wait_for_timeout(350)
        page.evaluate("window.scrollTo(0, 140)")
        page.wait_for_timeout(300)
        p4 = FRAMES_DIR / "raw_04_share.png"
        page.screenshot(path=str(p4))
        shots["04_share"] = p4

        browser.close()
    return shots


def compose_slide(sc: dict[str, str], shot_path: Path | None, out_path: Path) -> None:
    img = Image.new("RGB", (W, H), (11, 16, 30))
    draw = ImageDraw.Draw(img)
    draw.rectangle([0, 0, W, 118], fill=(18, 25, 48))
    draw.line([0, 118, W, 118], fill=(46, 62, 108), width=2)

    f_tag = load_font(20, bold=True)
    f_title = load_font(33, bold=True)
    f_sub = load_font(22, bold=False)
    f_big = load_font(46, bold=True)
    f_med = load_font(27, bold=True)
    f_mono = load_font(23, bold=False)

    draw.text((54, 18), sc["tag"], fill=(255, 119, 34), font=f_tag)
    draw.text((54, 52), sc["title"], fill=(238, 244, 255), font=f_title)

    if shot_path and shot_path.exists():
        shot = Image.open(shot_path).convert("RGB")
        max_w, max_h = W - 108, H - 252
        scale = min(max_w / shot.width, max_h / shot.height)
        nw, nh = int(shot.width * scale), int(shot.height * scale)
        x0, y0 = (W - nw) // 2, 136 + (max_h - nh) // 2
        draw.rounded_rectangle([x0 - 4, y0 - 4, x0 + nw + 4, y0 + nh + 4], radius=14, outline=(255, 69, 0), width=3)
        img.paste(shot.resize((nw, nh), Image.Resampling.LANCZOS), (x0, y0))
    else:
        draw.rounded_rectangle([80, 155, W - 80, H - 135], radius=24, fill=(18, 25, 48), outline=(46, 62, 108), width=3)
        draw.text((130, 198), "SignalGrid Daily — Built for Reddit Devvit Web", fill=(255, 119, 34), font=f_big)
        bullets = [
            "1. Deterministic Daily 5x5 Circuit Boards: Identical UTC Seed for Entire Subreddit",
            "2. Full Controls & Audio: Click/Touch + WASD/Arrows + WebAudio Synth Sound FX",
            "3. Devvit Cloud Backend: Subreddit Triggers, Mod Menu & Redis Daily Leaderboard",
            "4. Built-in Virality: 1-Click Spoiler-Free Reddit Comment Emoji Grid Cards",
            "5. Verified Quality: 9 / 9 Deterministic Engine & Leaderboard Unit Tests PASSING",
        ]
        y = 295
        for b in bullets:
            draw.rounded_rectangle([130, y, W - 130, y + 68], radius=12, fill=(11, 16, 30), outline=(56, 76, 130), width=2)
            draw.text((158, y + 18), b, fill=(235, 240, 255), font=f_med)
            y += 86
        draw.rounded_rectangle([130, 750, W - 130, 892], radius=16, fill=(32, 20, 26), outline=(255, 69, 0), width=3)
        draw.text((160, 774), "Devvit Portal:  https://developers.reddit.com/apps/signalgrid-daily", fill=(255, 166, 115), font=f_mono)
        draw.text((160, 826), "GitHub & Web:   https://briantrivo.github.io/signalgrid-daily/web/index.html", fill=(238, 244, 255), font=f_mono)

    draw.rectangle([0, H - 96, W, H], fill=(13, 18, 33))
    draw.line([0, H - 96, W, H - 96], fill=(46, 62, 108), width=2)
    draw.text((54, H - 64), sc["subtitle"], fill=(215, 224, 248), font=f_sub)
    img.save(out_path)


async def generate_audio() -> dict[str, Path]:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    out: dict[str, Path] = {}
    for sc in SCENES:
        p = AUDIO_DIR / f"{sc['id']}.mp3"
        await edge_tts.Communicate(sc["narration"], VOICE, rate="+3%").save(str(p))
        out[sc["id"]] = p
    return out


def probe_dur(p: Path) -> float:
    return float(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(p)],
            text=True,
        ).strip()
    )


def render_mp4(slides: dict[str, Path], audios: dict[str, Path]) -> dict[str, float]:
    segs: list[Path] = []
    durs: dict[str, float] = {}
    for sc in SCENES:
        sid = sc["id"]
        d = probe_dur(audios[sid]) + 0.65
        durs[sid] = round(d, 2)
        seg = FRAMES_DIR / f"seg_{sid}.mp4"
        subprocess.run(
            ["ffmpeg", "-y", "-loop", "1", "-i", str(slides[sid]), "-i", str(audios[sid]), "-c:v", "libx264", "-tune", "stillimage", "-r", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-t", f"{d:.2f}", "-shortest", str(seg)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        segs.append(seg)
    cfile = FRAMES_DIR / "concat.txt"
    cfile.write_text("\n".join(f"file '{s.as_posix()}'" for s in segs), encoding="utf-8")
    subprocess.run(
        ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(cfile), "-c", "copy", "-movflags", "+faststart", str(OUTPUT_MP4)],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    return durs


def main() -> None:
    DEMO_DIR.mkdir(parents=True, exist_ok=True)
    httpd, port = start_static_server()
    try:
        shots = capture_screenshots(f"http://127.0.0.1:{port}/index.html")
    finally:
        httpd.shutdown()
        httpd.server_close()

    slides = {}
    for sc in SCENES:
        out = FRAMES_DIR / f"slide_{sc['id']}.png"
        compose_slide(sc, shots.get(sc["id"]), out)
        slides[sc["id"]] = out
    audios = asyncio.run(generate_audio())
    durs = render_mp4(slides, audios)
    print(json.dumps({
        "output": str(OUTPUT_MP4),
        "total_duration_sec": round(probe_dur(OUTPUT_MP4), 2),
        "size_mb": round(OUTPUT_MP4.stat().st_size / (1024 * 1024), 2),
        "scene_durations": durs,
    }, indent=2))


if __name__ == "__main__":
    main()
