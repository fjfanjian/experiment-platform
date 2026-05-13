"""Tmux session management — ported from experiment-queue tmux.py."""

import os
import shlex
import subprocess
from pathlib import Path
from typing import Optional


def _run_tmux(args: list[str], check: bool = True) -> subprocess.CompletedProcess:
    cmd = ["tmux"] + args
    return subprocess.run(cmd, capture_output=True, text=True, check=check)


def session_exists(name: str) -> bool:
    try:
        result = _run_tmux(["has-session", "-t", name], check=False)
        return result.returncode == 0
    except Exception:
        return False


def create_session(name: str, command: str, workdir: Optional[str] = None) -> None:
    workdir = workdir or os.getcwd()
    args = ["new-session", "-d", "-s", name, "-c", workdir]
    args.extend([command])
    _run_tmux(args)


def kill_session(name: str) -> bool:
    if not session_exists(name):
        return False
    _run_tmux(["kill-session", "-t", name])
    return True


def send_keys(name: str, keys: str) -> None:
    _run_tmux(["send-keys", "-t", name, keys])


def capture_pane(name: str, lines: int = 50) -> str:
    result = _run_tmux(
        ["capture-pane", "-t", name, "-p", "-S", f"-{lines}"],
        check=False,
    )
    return result.stdout


def attach_session(name: str) -> None:
    os.execvp("tmux", ["tmux", "attach", "-t", name])


def pipe_pane(name: str, log_file: Path) -> None:
    _run_tmux(["pipe-pane", "-t", name, "-o", f"cat >> {shlex.quote(str(log_file))}"])


def build_wrapper_script(
    command: str,
    exit_code_file: Path,
    working_dir: str = ".",
    conda_env: str = "",
) -> str:
    if conda_env:
        escaped_cmd = command.replace("\\", "\\\\").replace('"', '\\"')
        run_cmd = f'conda run --no-capture-output -n {shlex.quote(conda_env)} bash -c "{escaped_cmd}"'
    else:
        run_cmd = command

    script = f"""#!/bin/bash
cd {shlex.quote(working_dir)} || exit 1
sleep 0.3
{run_cmd}
_EXIT=$?
echo $_EXIT > {shlex.quote(str(exit_code_file))}
rm -- "$0"
exit $_EXIT
"""
    return script


def launch_experiment(
    session_name: str,
    command: str,
    log_file: Path,
    exit_code_file: Path,
    working_dir: str = ".",
    conda_env: str = "",
) -> None:
    log_file.parent.mkdir(parents=True, exist_ok=True)
    exit_code_file.parent.mkdir(parents=True, exist_ok=True)
    log_file.write_text("")

    script_path = log_file.parent / f".{session_name}_wrapper.sh"
    script = build_wrapper_script(command, exit_code_file, working_dir, conda_env)
    script_path.write_text(script)
    script_path.chmod(0o755)

    bash_cmd = f"bash {shlex.quote(str(script_path))}"
    create_session(session_name, bash_cmd, working_dir)

    # Wrapper script self-deletes via `rm -- "$0"` after execution

    pipe_pane(session_name, log_file)


def read_exit_code(exit_code_file: Path) -> Optional[int]:
    try:
        if exit_code_file.exists():
            content = exit_code_file.read_text().strip()
            return int(content)
    except (ValueError, OSError):
        pass
    return None
