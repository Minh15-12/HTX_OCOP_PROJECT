"""
Tổng hợp video demo Full HD 1080p hoàn chỉnh từ:
  1. Clips quay tự động bằng Playwright (frontend/e2e/demo/output/clips/*.webm)
  2. Giọng đọc thuyết minh tiếng Việt mã nguồn mở VieNeu-TTS (48 kHz)
  3. Phụ đề tiếng Việt (.srt + đốt trực tiếp lên video qua libass)

Cách chạy:
  <vieneu-venv>\\Scripts\\python.exe frontend\\e2e\\demo\\build_demo_video.py
  <vieneu-venv>\\Scripts\\python.exe frontend\\e2e\\demo\\build_demo_video.py --voice=<voice_id>
  <vieneu-venv>\\Scripts\\python.exe frontend\\e2e\\demo\\build_demo_video.py --skip-tts
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("PYTHONUNBUFFERED", "1")

SCRIPT_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = SCRIPT_DIR / "output"
CLIPS_DIR = OUTPUT_DIR / "clips"
AUDIO_DIR = OUTPUT_DIR / "audio"
SEGMENTS_DIR = OUTPUT_DIR / "segments"
MANIFEST_PATH = OUTPUT_DIR / "timeline_manifest.json"
FINAL_MP4 = OUTPUT_DIR / "HTX_OCOP_Demo_FullHD.mp4"
FINAL_SRT = OUTPUT_DIR / "HTX_OCOP_Demo_FullHD.srt"
EXPORT_DIR = Path(r"F:\Hop_Tac_Xa_NN_So_Hoa_OCOP")


def find_ffmpeg() -> str:
    found = shutil.which("ffmpeg")
    if found:
        return found
    # Thử lấy binary bundled từ imageio-ffmpeg (có sẵn ở Python hệ thống hoặc venv)
    for py_exe in [
        sys.executable,
        r"C:\Users\Maxsys\AppData\Local\Programs\Python\Python314\python.exe",
    ]:
        if not Path(py_exe).exists():
            continue
        try:
            out = subprocess.check_output(
                [py_exe, "-c", "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"],
                text=True,
                stderr=subprocess.DEVNULL,
            ).strip()
            if out and Path(out).exists():
                return out
        except Exception:
            continue
    raise RuntimeError("Không tìm thấy ffmpeg. Vui lòng cài ffmpeg hoặc imageio-ffmpeg.")


def probe_duration(ffmpeg_exe: str, media_path: Path) -> float:
    res = subprocess.run(
        [ffmpeg_exe, "-i", str(media_path)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="ignore",
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", res.stderr)
    if not m:
        raise RuntimeError(f"Không đọc được thời lượng file: {media_path}\n{res.stderr[-400:]}")
    h, mn, s = int(m.group(1)), int(m.group(2)), float(m.group(3))
    return h * 3600 + mn * 60 + s


def format_srt_time(seconds: float) -> str:
    ms = int(round(max(0.0, seconds) * 1000))
    h, ms = divmod(ms, 3_600_000)
    mn, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1_000)
    return f"{h:02d}:{mn:02d}:{s:02d},{ms:03d}"


def format_ass_time(seconds: float) -> str:
    cs = int(round(max(0.0, seconds) * 100))
    h, cs = divmod(cs, 360_000)
    mn, cs = divmod(cs, 6_000)
    s, cs = divmod(cs, 100)
    return f"{h:d}:{mn:02d}:{s:02d}.{cs:02d}"


def split_subtitle_chunks(text: str, max_chars: int = 92) -> list[str]:
    words = text.strip().split()
    if not words:
        return []
    chunks = []
    cur = ""
    for w in words:
        if len(cur) + len(w) + (1 if cur else 0) <= max_chars:
            cur = f"{cur} {w}".strip()
        else:
            chunks.append(cur)
            cur = w
    if cur:
        chunks.append(cur)
    return chunks


def generate_ass_for_scene(scene_title: str, subtitle_text: str, duration: float, ass_path: Path) -> None:
    chunks = split_subtitle_chunks(subtitle_text, max_chars=96)
    header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: SubStyle,Segoe UI,30,&H00FFFFFF,&H000000FF,&H00101828,&HB80F172A,1,0,0,0,100,100,0,0,3,10,0,2,80,80,36,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header]
    if chunks:
        # Căn phụ đề theo trọng số ký tự trong thời lượng lời thoại (trừ 0.5s cuối)
        usable = max(1.0, duration - 0.6)
        total_len = sum(len(c) for c in chunks)
        t_cur = 0.25
        for c in chunks:
            seg = usable * (len(c) / total_len)
            t_end = min(duration - 0.15, t_cur + seg)
            safe_text = c.replace("{", "(").replace("}", ")")
            lines.append(
                f"Dialogue: 0,{format_ass_time(t_cur)},{format_ass_time(t_end)},SubStyle,,0,0,0,,{safe_text}\n"
            )
            t_cur = t_end
    ass_path.write_text("".join(lines), encoding="utf-8")


def escape_ffmpeg_filter_path(path_obj: Path) -> str:
    # Escape chuẩn Windows cho bộ lọc libass của FFmpeg
    p = str(path_obj.resolve()).replace("\\", "/")
    p = p.replace(":", "\\:")
    p = p.replace("'", "\\'")
    return p


def generate_narrations(scenes: list[dict], mode: str, voice_id: str | None, force: bool) -> None:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    need = [s for s in scenes if force or not (AUDIO_DIR / f"{s['id']}.wav").exists()]
    if not need:
        print("✓ Đã có sẵn toàn bộ file âm thanh WAV (bỏ qua bước tổng hợp TTS).")
        return

    from vieneu import Vieneu

    print(f"\n🎙️ Đang khởi tạo VieNeu-TTS (mode={mode})...")
    t0 = time.time()
    tts = Vieneu(mode=mode)
    print(f"  ✓ Khởi tạo xong trong {time.time() - t0:.1f}s")

    preset_voice = None
    try:
        voices = tts.list_preset_voices()
        if voices:
            print(f"  • Số giọng mẫu có sẵn: {len(voices)}")
            if voice_id:
                preset_voice = tts.get_preset_voice(voice_id)
                print(f"  • Đã chọn giọng: {voice_id}")
    except Exception as e:
        print(f"  ! Không đọc được danh sách giọng mẫu ({e}), dùng giọng mặc định.")

    for s in need:
        wav_path = AUDIO_DIR / f"{s['id']}.wav"
        print(f"  ▶ Sinh lời bình [{s['id']}]...")
        ts = time.time()
        kwargs = {"text": s["ttsText"]}
        if preset_voice is not None:
            kwargs["voice"] = preset_voice
        audio = tts.infer(**kwargs)
        tts.save(audio, str(wav_path))
        print(f"    ✓ Đã lưu {wav_path.name} ({time.time() - ts:.1f}s)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build Full HD demo video with VieNeu-TTS narration")
    parser.add_argument("--mode", default="v3turbo", choices=["v3turbo", "v3nano"])
    parser.add_argument("--voice", default=None, help="Preset voice ID from VieNeu-TTS")
    parser.add_argument("--skip-tts", action="store_true", help="Reuse existing WAV files")
    parser.add_argument("--force-tts", action="store_true", help="Regenerate all WAV files")
    parser.add_argument("--no-burn-subs", action="store_true", help="Skip burning ASS subtitles")
    args = parser.parse_args()

    if not MANIFEST_PATH.exists():
        raise FileNotFoundError(f"Chưa có manifest: {MANIFEST_PATH}. Hãy chạy npm run demo:record trước.")

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    scenes = [s for s in manifest.get("scenes", []) if s.get("status") == "OK"]
    if not scenes:
        raise RuntimeError("Không có phân cảnh nào status=OK trong timeline_manifest.json")

    ffmpeg_exe = find_ffmpeg()
    print(f"🔧 FFmpeg: {ffmpeg_exe}")

    if not args.skip_tts:
        generate_narrations(scenes, args.mode, args.voice, args.force_tts)

    SEGMENTS_DIR.mkdir(parents=True, exist_ok=True)
    segment_paths: list[Path] = []
    srt_entries: list[str] = []
    srt_idx = 1
    global_t = 0.0

    print("\n🎞️ Đang đồng bộ video + lời bình VieNeu-TTS + phụ đề cho từng phân cảnh...")
    for s in scenes:
        sid = s["id"]
        clip_path = OUTPUT_DIR / s["videoFile"]
        wav_path = AUDIO_DIR / f"{sid}.wav"
        seg_path = SEGMENTS_DIR / f"{sid}.mp4"
        ass_path = SEGMENTS_DIR / f"{sid}.ass"

        if not clip_path.exists():
            raise FileNotFoundError(f"Thiếu clip video: {clip_path}")
        if not wav_path.exists():
            raise FileNotFoundError(f"Thiếu file âm thanh: {wav_path}")

        v_dur = probe_duration(ffmpeg_exe, clip_path)
        a_dur = probe_duration(ffmpeg_exe, wav_path)
        # Thêm 0.8s đệm nhẹ cuối cảnh để chuyển cảnh tự nhiên
        target_dur = max(v_dur, a_dur + 0.8)
        pad_video = max(0.0, target_dur - v_dur)

        # Tạo phụ đề ASS + tích lũy SRT toàn phim
        subtitle_text = s.get("subtitle", "")
        generate_ass_for_scene(s.get("title", ""), subtitle_text, a_dur + 0.3, ass_path)

        chunks = split_subtitle_chunks(subtitle_text, max_chars=96)
        if chunks:
            usable = max(1.0, a_dur - 0.1)
            total_len = sum(len(c) for c in chunks)
            local_t = 0.25
            for c in chunks:
                seg_d = usable * (len(c) / total_len)
                srt_entries.append(
                    f"{srt_idx}\n{format_srt_time(global_t + local_t)} --> {format_srt_time(global_t + local_t + seg_d)}\n{c}\n\n"
                )
                srt_idx += 1
                local_t += seg_d

        vf_parts = [
            "scale=1920:1080:force_original_aspect_ratio=decrease",
            "pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=#0f172a",
            "fps=30",
        ]
        if pad_video > 0.05:
            vf_parts.append(f"tpad=stop_mode=clone:stop_duration={pad_video:.3f}")
        if not args.no_burn_subs:
            vf_parts.append(f"ass='{escape_ffmpeg_filter_path(ass_path)}'")

        vf = ",".join(vf_parts)
        af = f"apad=pad_dur={target_dur:.3f},atrim=0:{target_dur:.3f},aresample=48000"

        cmd = [
            ffmpeg_exe,
            "-y",
            "-i", str(clip_path),
            "-i", str(wav_path),
            "-vf", vf,
            "-af", af,
            "-t", f"{target_dur:.3f}",
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "22",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "192k",
            "-ac", "2",
            "-ar", "48000",
            "-movflags", "+faststart",
            str(seg_path),
        ]
        print(f"  ▶ [{sid}] video={v_dur:.1f}s | audio={a_dur:.1f}s → target={target_dur:.1f}s")
        res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="ignore")
        if res.returncode != 0:
            raise RuntimeError(f"FFmpeg lỗi tại cảnh {sid}:\n{res.stderr[-1000:]}")

        segment_paths.append(seg_path)
        global_t += target_dur

    # Ghép tất cả phân cảnh thành 1 file MP4 duy nhất
    concat_file = SEGMENTS_DIR / "concat_list.txt"
    concat_lines = [f"file '{str(p.resolve()).replace(chr(92), '/')}'\n" for p in segment_paths]
    concat_file.write_text("".join(concat_lines), encoding="utf-8")

    print(f"\n🔗 Đang ghép {len(segment_paths)} phân cảnh thành MP4 hoàn chỉnh...")
    concat_cmd = [
        ffmpeg_exe,
        "-y",
        "-f", "concat",
        "-safe", "0",
        "-i", str(concat_file),
        "-c", "copy",
        "-movflags", "+faststart",
        str(FINAL_MP4),
    ]
    res = subprocess.run(concat_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="ignore")
    if res.returncode != 0:
        raise RuntimeError(f"FFmpeg concat lỗi:\n{res.stderr[-1000:]}")

    FINAL_SRT.write_text("".join(srt_entries), encoding="utf-8")
    final_dur = probe_duration(ffmpeg_exe, FINAL_MP4)
    final_mb = FINAL_MP4.stat().st_size / (1024 * 1024)
    print(f"\n✅ HOÀN TẤT VIDEO DEMO!")
    print(f"   • MP4 : {FINAL_MP4} ({final_mb:.1f} MB, {final_dur:.1f}s = {final_dur/60:.1f} phút)")
    print(f"   • SRT : {FINAL_SRT}")

    if EXPORT_DIR.exists():
        dst_mp4 = EXPORT_DIR / "Video_Demo_HTX_OCOP_FullHD.mp4"
        dst_srt = EXPORT_DIR / "Video_Demo_HTX_OCOP_FullHD.srt"
        shutil.copy2(FINAL_MP4, dst_mp4)
        shutil.copy2(FINAL_SRT, dst_srt)
        print(f"   • Đã sao chép ra: {dst_mp4}")


if __name__ == "__main__":
    main()
