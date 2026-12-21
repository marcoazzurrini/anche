"""Private, source-based installation for the owner's Apple Silicon development Mac."""
import ctypes
import fcntl
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import time

LABEL = "dev.anche.desktop.update"
DOMAIN = f"gui/{os.getuid()}"
PLIST = Path.home() / "Library/LaunchAgents" / (LABEL + ".plist")
ROOT = Path.home() / "Library/Application Support/AncheUpdater"
APP = Path("/Applications/Anche.app")
REPO = "https://github.com/marcoazzurrini/anche.git"
MARK = "Contents/Resources/anche-revision"
GIT = ["/usr/bin/git", "-c", "credential.helper=", "-c", "core.hooksPath=/dev/null"]


def output(*args, cwd=None):
    return subprocess.check_output(args, cwd=cwd, text=True, timeout=90).strip()


def revision(bundle):
    if bundle.is_symlink():
        raise ValueError("Refusing to replace a symlink")
    if not bundle.exists():
        return None
    sha = (bundle / MARK).read_text().strip()
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("Unrecognized installation")
    return sha


def running():
    processes = output("/bin/ps", "-axww", "-o", "comm=")
    return any(line.startswith(str(APP) + "/") for line in processes.splitlines())


def swap(first, second):
    # Darwin RENAME_SWAP exchanges both directories in a single filesystem operation.
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.renamex_np(os.fsencode(first), os.fsencode(second), 2):
        raise OSError(ctypes.get_errno(), "Could not exchange app bundles")


def publish(bundle, sha):
    info = json.loads((bundle / "Contents/Resources/version.json").read_text())
    if (info["identifier"], info["channel"]) != ("dev.anche.desktop", "stable"):
        raise ValueError("Unexpected app identifier or release channel")
    for name in ("launcher", "bun"):
        if not os.access(bundle / "Contents/MacOS" / name, os.X_OK):
            raise ValueError("Incomplete bundle")
    for entry in ("bun/index.js", "views/mainview/index.html"):
        if not (bundle / "Contents/Resources/app" / entry).is_file():
            raise ValueError("Incomplete app resources")
    # Electrobun supplies CFBundleVersion but omits the display version.
    path = bundle / "Contents/Info.plist"
    metadata = plistlib.loads(path.read_bytes())
    metadata.update(CFBundleDisplayName="Anche", CFBundleShortVersionString=info["version"])
    path.write_bytes(plistlib.dumps(metadata))
    (bundle / MARK).write_text(sha + "\n")
    if running():
        pending = ROOT / "pending"
        if bundle != pending:
            bundle.rename(pending)
        print("Anche is open. Staged", sha)
        return
    if revision(APP):
        previous = ROOT / "previous"
        if previous.exists():
            shutil.rmtree(previous)
        swap(bundle, APP)
        bundle.rename(previous)
    else:
        bundle.rename(APP)
    print("Installed", sha)
    refresh_registration()


def refresh_registration():
    helper = Path("/System/Library/Frameworks/CoreServices.framework/Frameworks/"
                  "LaunchServices.framework/Support/lsregister")
    if helper.exists():
        subprocess.run([helper, "-f", APP], check=False)
    subprocess.run(["/usr/bin/mdimport", APP], check=False)


def request_restart():
    # The running app checkpoints a stable screen and removes the request before
    # quitting. Never force it out of an edit, recording or outstanding request.
    directory = Path.home() / "Library/Application Support/dev.anche.desktop/stable"
    request = directory / "restart-request"
    with tempfile.NamedTemporaryFile(dir=directory, delete=False) as stream:
        stream.write(os.urandom(16).hex().encode())
    os.replace(stream.name, request)
    try:
        deadline = time.monotonic() + 6
        while request.exists() and time.monotonic() < deadline:
            time.sleep(0.1)
        if request.exists():
            return False
        deadline = time.monotonic() + 15
        while running() and time.monotonic() < deadline:
            time.sleep(0.1)
        return not running()
    finally:
        request.unlink(missing_ok=True)


def apply_pending():
    pending = ROOT / "pending"
    sha = revision(pending)
    if not sha:
        return
    reopen = running()
    if reopen and not request_restart():
        print("Anche is busy. Will retry the staged update.")
        return
    try:
        publish(pending, sha)
    finally:
        if reopen and not running():
            subprocess.run(["/usr/bin/open", "-g", str(APP)], check=True)


def update(latest=False):
    current = revision(APP)
    pending = ROOT / "pending"
    ready = revision(pending)
    if ready and not latest:
        apply_pending()
        return
    remote = output(*GIT, "ls-remote", "--exit-code", REPO, "refs/heads/main").split()[0]
    if remote == ready:
        apply_pending()
        return
    if remote == current:
        print("Current", current)
        return
    with tempfile.TemporaryDirectory(dir=ROOT, suffix=".noindex") as folder:
        source = Path(folder) / "source"
        output(*GIT, "clone", "--single-branch", "--branch", "main", REPO, source)
        sha = output(*GIT, "rev-parse", "HEAD", cwd=source)
        if current:
            output(*GIT, "merge-base", "--is-ancestor", current, sha, cwd=source)
        number = output(*GIT, "rev-list", "--first-parent", "--count", "HEAD", cwd=source)
        env = dict(os.environ, ANCHE_LOCAL_BUILD=number)
        for command in (["bun", "install", "--frozen-lockfile"],
                        ["bun", "run", "--filter", "@anche/desktop", "build"]):
            subprocess.run(command, cwd=source, env=env, check=True, timeout=900)
        # Supersede an older staged build only after its replacement was built.
        prior = Path(folder) / "superseded"
        if ready:
            pending.rename(prior)
        try:
            publish(source / "apps/desktop/build/stable-macos-arm64/Anche.app", sha)
        except Exception:
            if prior.exists() and not pending.exists():
                prior.rename(pending)
            raise
        apply_pending()


def register():
    bun, node = shutil.which("bun"), shutil.which("node")
    if not bun or not node:
        raise RuntimeError("Install Bun and Node first")
    path = f"{Path(bun).parent}:{Path(node).resolve().parent}:/usr/bin:/bin:/usr/sbin:/sbin"
    helper = ROOT / "mac_update.py"
    unload()
    shutil.copyfile(__file__, helper)
    PLIST.parent.mkdir(exist_ok=True, parents=True)
    job = dict(Label=LABEL, ProgramArguments=["/usr/bin/python3", str(helper), "tick"],
               EnvironmentVariables={"PATH": path}, StartInterval=60, RunAtLoad=True,
               ProcessType="Standard", LowPriorityIO=True)
    (ROOT / "checked").unlink(missing_ok=True)
    PLIST.write_bytes(plistlib.dumps(job))
    subprocess.run(["launchctl", "bootstrap", DOMAIN, PLIST], check=True)


def unload():
    service = DOMAIN + "/" + LABEL
    if subprocess.run(["launchctl", "print", service], capture_output=True).returncode == 0:
        subprocess.run(["launchctl", "bootout", service], check=True)
    PLIST.unlink(missing_ok=True)


def main(action):
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    if action == "disable":
        unload()
        return
    if action == "rollback":
        previous = ROOT / "previous"
        if running() or not revision(APP) or not revision(previous):
            raise RuntimeError("Quit Anche and check that a previous build exists")
        unload()
        swap(previous, APP)
        refresh_registration()
        print("Restored", revision(APP), "and disabled automatic updates")
        return
    if action == "install":
        register()
    elif action in ("update", "tick"):
        os.environ["GIT_TERMINAL_PROMPT"] = "0"
        with (ROOT / "lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            checked = ROOT / "checked"
            if action == "tick":
                if not (ROOT / "pending").exists() and checked.exists() and 0 <= time.time() - checked.stat().st_mtime < 900:
                    return
            checked.touch()
            log = ROOT / "update.log"
            if log.exists() and log.stat().st_size > 1_000_000:
                log.replace(ROOT / "update.previous.log")
            with log.open("a") as stream:
                os.dup2(stream.fileno(), 1)
                os.dup2(stream.fileno(), 2)
                print(time.ctime(), "Checking protected main", flush=True)
                update(latest=action == "update")
    else:
        raise ValueError("Expected install, update, rollback or disable")


if __name__ == "__main__":
    main(sys.argv[1])
