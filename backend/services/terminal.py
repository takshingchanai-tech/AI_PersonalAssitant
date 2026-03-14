"""
Terminal service: execute shell commands on the host machine.
"""

import subprocess
import logging
import os

logger = logging.getLogger(__name__)

MAX_OUTPUT_LENGTH = 8000  # truncate very long outputs to avoid blowing up context


def run_command(cmd: str, cwd: str = None, timeout: int = 30) -> dict:
    """
    Run a shell command. Returns {"cmd", "output", "exit_code"}.
    stdout and stderr are merged into output.
    """
    if not cmd or not cmd.strip():
        return {"cmd": cmd, "output": "(empty command)", "exit_code": 1}

    working_dir = os.path.expanduser(cwd) if cwd else os.path.expanduser("~")

    try:
        result = subprocess.run(
            cmd,
            shell=True,
            capture_output=True,
            text=True,
            timeout=timeout,
            cwd=working_dir,
        )
        output = result.stdout
        if result.stderr:
            output += ("\n" if output else "") + result.stderr
        output = output.rstrip()

        if len(output) > MAX_OUTPUT_LENGTH:
            output = output[:MAX_OUTPUT_LENGTH] + f"\n... (output truncated at {MAX_OUTPUT_LENGTH} chars)"

        return {
            "cmd": cmd,
            "output": output or "(no output)",
            "exit_code": result.returncode,
        }
    except subprocess.TimeoutExpired:
        return {"cmd": cmd, "output": f"Command timed out after {timeout}s", "exit_code": -1}
    except Exception as e:
        logger.error(f"Terminal execution error: {e}")
        return {"cmd": cmd, "output": str(e), "exit_code": -1}
