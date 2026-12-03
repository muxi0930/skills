"""Save the audio linked by a song page and verify it using macOS Core Audio."""

import argparse
import os
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path


def filename_part(text):
    value = re.sub(r"[/\\:\x00-\x1f]", "_", text).strip()
    if not value:
        raise argparse.ArgumentTypeError("歌名和歌手不能为空")
    return value


def save(args):
    args.output_dir.mkdir(parents=True, exist_ok=True)
    dest = args.output_dir.resolve() / f"{args.artist} - {args.title}.mp3"
    if dest.exists():
        print(f"已存在，跳过：{dest}")
        return

    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        audio = Path(tmp) / "source.mp3"
        decoded = Path(tmp) / "decoded.wav"
        subprocess.run([
            "curl", "--http1.1", "--fail", "--silent", "--show-error",
            "--location", "--proto", "=http,https", "--retry", "2",
            "--max-time", "120", "--referer", args.referer,
            "--output", str(audio), "--", args.url,
        ], check=True)
        info = subprocess.check_output(["afinfo", audio], text=True)
        if not re.search(r"File type ID:\s*MPG3\b", info):
            raise ValueError("按钮返回的文件不是 MP3")
        subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16", audio, decoded], check=True)
        with wave.open(str(decoded)) as wav:
            seconds = wav.getnframes() / wav.getframerate()
        if seconds <= 0:
            raise ValueError("音频为空")
        expected = args.expected_seconds
        if expected is not None and abs(seconds - expected) > 5:
            raise ValueError(f"解码时长 {seconds:.1f} 秒，与条目时长 {expected:g} 秒不符")
        bitrate = re.search(r"bit rate:\s*(\d+)", info)
        quality = f"{round(int(bitrate[1]) / 1000)} kbps" if bitrate else "码率未知"
        try:
            os.link(audio, dest)
        except FileExistsError:
            print(f"已存在，跳过：{dest}")
            return
        print(f"{dest} | {seconds:.1f} 秒 | {quality}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", required=True, help="高品质MP3 按钮的目标 URL")
    parser.add_argument("--referer", required=True, help="所选歌曲详情页 URL")
    parser.add_argument("--artist", required=True, type=filename_part)
    parser.add_argument("--title", required=True, type=filename_part)
    parser.add_argument("--expected-seconds", type=float)
    parser.add_argument("--output-dir", type=Path, default=Path.cwd())
    try:
        save(parser.parse_args())
    except subprocess.CalledProcessError as exc:
        sys.exit(f"{exc.cmd[0]} 失败（退出码 {exc.returncode}）")
    except (OSError, ValueError, wave.Error, EOFError) as exc:
        sys.exit(f"保存失败：{exc}")
