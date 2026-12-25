"""Run the local web app with python run.py. Stop with Ctrl+C."""
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "frontend"
API = ROOT / "backend"
HOST = "127.0.0.1"


def start_local_ollama(env):
    directory = ROOT / ".local-run"
    exe = directory / "ollama/ollama.exe"
    if "ITINERARY_MODEL_URL" in env or not exe.exists() or not available(11434):
        return None
    settings = dict(env, OLLAMA_MODELS=str(directory / "models"), OLLAMA_NO_CLOUD="1",
                    OLLAMA_HOST="127.0.0.1:11434", TEMP=str(directory), TMP=str(directory))
    with (directory / "server.log").open("ab") as log:
        server = subprocess.Popen([exe, "serve"], env=settings, stdout=log, stderr=log,
                                  creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    for _ in range(60):
        if server.poll() is not None or not available(11434):
            break
        time.sleep(0.2)
    return server


def available(port):
    with socket.socket() as sock:
        try:
            sock.bind((HOST, port))
            return True
        except OSError:
            return False


def main():
    if not available(3000):
        sys.exit("Port 3000 is busy. Check http://127.0.0.1:3000 first.")
    port = next(p for p in range(8000, 8100) if available(p))
    origin = f"http://{HOST}:{port}"
    python = API / "venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    node = shutil.which("node")
    nextjs = WEB / "node_modules/next/dist/bin/next"
    if not node or not nextjs.exists():
        sys.exit("Install Node.js and run npm install --prefix frontend --cache .npm-local")
    env = dict(os.environ, BACKEND_ORIGIN=origin, NEXT_TELEMETRY_DISABLED="1",
               SMART_TRAVEL_DOCKER_DEV="1")
    env.setdefault("JWT_SECRET_KEY", secrets.token_urlsafe(48))
    ollama = start_local_ollama(env)
    if "ITINERARY_MODEL_URL" not in env:
        try:
            with urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=1) as res:
                import json
                models = [m["name"] for m in json.load(res)["models"]]
            for model in ("qwen3:1.7b", "qwen3:4b"):
                if model in models:
                    env.update(ITINERARY_MODEL_URL="http://127.0.0.1:11434/v1", ITINERARY_MODEL=model)
                    break
        except (OSError, ValueError, KeyError, TypeError):
            pass
    print("Chat:", env.get("ITINERARY_MODEL", "local catalogue"), flush=True)
    if not env.get("MYSQL_HOST"):
        print("Local mode: accounts are temporary. Docker data is not connected.", flush=True)
    processes = []
    try:
        processes.append(subprocess.Popen([python if python.exists() else sys.executable,
            "-m", "uvicorn", "app.main:app", "--host", HOST, "--port", str(port)], cwd=API, env=env))
        processes.append(subprocess.Popen([node, nextjs, "dev", "--webpack", "--hostname", HOST,
            "--port", "3000"], cwd=WEB, env=env))
        print(f"Web http://{HOST}:3000  |  API {origin}  |  Ctrl+C to stop", flush=True)
        while all(proc.poll() is None for proc in processes):
            time.sleep(0.5)
        sys.exit("One service stopped. Check the log above.")
    except KeyboardInterrupt:
        pass
    finally:
        for proc in reversed(([ollama] if ollama else []) + processes):
            if proc.poll() is None:
                if os.name == "nt":
                    subprocess.run(["taskkill", "/PID", str(proc.pid), "/T", "/F"])
                else:
                    proc.terminate()


if __name__ == "__main__":
    main()
