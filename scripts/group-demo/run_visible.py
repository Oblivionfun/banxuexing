"""由用户会话直接运行获得辅助功能授权的 visible-text，避免把权限授给终端或 Node。"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import secrets
import select
import subprocess
import sys
import tempfile
import time

MAX_OUTPUT = 1024 * 1024


def control(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["/bin/launchctl", *args], capture_output=True, timeout=2, check=False,
    )


def read_result(fd: int, job: str) -> tuple[int, bytes]:
    # stdout 是当前用户的私有管道。边读边等，避免长消息塞满管道。
    deadline = time.monotonic() + 9
    data = bytearray()
    while time.monotonic() < deadline:
        if select.select([fd], [], [], 0.1)[0]:
            data.extend(os.read(fd, 65536))
            if len(data) > MAX_OUTPUT:
                return 7, b""
            continue
        status = control("print", job)
        if status.returncode:
            return 7, b""
        code = re.search(rb"(?m)^\s*last exit code = (\d+)\s*$", status.stdout)
        if not code:
            continue
        result = int(code.group(1))
        if result:
            return result if result in range(2, 8) else 7, b""
        # 进程可能恰好在查状态时完成，先排空残余输出。
        if select.select([fd], [], [], 0)[0]:
            continue
        if not data or not isinstance(json.loads(data), dict):
            return 7, b""
        return 0, bytes(data)
    return 7, b""


def reader_path() -> Path:
    source = Path(__file__).resolve(strict=True).with_name("visible-text.swift")
    version = hashlib.sha256(source.read_bytes()).hexdigest()[:10]
    return source.with_name("visible-text-" + version)


def run(check: bool) -> int:
    helper = reader_path().resolve(strict=True)
    target = {} if check else {key: os.environ.get(key, "") for key in ("BXX_OCR_ROOM", "BXX_OCR_SENDER")}
    if any(not value.strip() for value in target.values()):
        return 2
    domain = f"gui/{os.getuid()}"
    label = "com.banxuexing.wecom.read." + secrets.token_hex(12)
    with tempfile.TemporaryDirectory(prefix="bxx-reader-") as directory:
        pipe = Path(directory) / "result"
        config = Path(directory) / "read.plist"
        os.mkfifo(pipe, 0o600)
        fd = os.open(pipe, os.O_RDWR | os.O_NONBLOCK)
        try:
            with config.open("xb") as f:
                plistlib.dump({
                    "Label": label,
                    "ProgramArguments": [str(helper)] + (["--check"] if check else []),
                    "RunAtLoad": True,
                    "EnvironmentVariables": target,
                    "StandardOutPath": str(pipe),
                }, f)
            if control("bootstrap", domain, str(config)).returncode:
                return 7
            config.unlink()
            code, payload = read_result(fd, domain + "/" + label)
        finally:
            os.close(fd)
            control("bootout", domain + "/" + label)
        if not code:
            sys.stdout.buffer.write(payload)
        return code


if __name__ == "__main__":
    os.umask(0o077)
    if sys.argv[1:] not in ([], ["--check"], ["--name"]):
        sys.exit(2)
    try:
        if sys.argv[1:] == ["--name"]:
            print(reader_path().name)
            sys.exit(0)
        sys.exit(run(bool(sys.argv[1:])))
    except (OSError, ValueError, subprocess.SubprocessError):
        sys.exit(7)
