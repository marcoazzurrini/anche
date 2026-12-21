import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import mac_update as updater


class InstallTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        self.app = root / "Anche.app"
        self.candidate = root / "new"
        self.previous = root / "previous"
        settings = patch.multiple(updater, ROOT=root, APP=self.app)
        settings.start()
        self.addCleanup(settings.stop)
        registration = patch.object(updater, "refresh_registration")
        registration.start()
        self.addCleanup(registration.stop)
        for bundle in (self.app, self.candidate):
            contents = bundle / "Contents"
            (contents / "MacOS").mkdir(parents=True)
            for name in ("launcher", "bun"):
                exe = contents / "MacOS" / name
                exe.touch(mode=0o755)
            for entry in ("bun/index.js", "views/mainview/index.html"):
                resource = contents / "Resources/app" / entry
                resource.parent.mkdir(parents=True, exist_ok=True)
                resource.touch()
            (contents / "Info.plist").write_bytes(updater.plistlib.dumps({}))
            (contents / "Resources/version.json").write_text(json.dumps(
                dict(identifier="dev.anche.desktop", channel="stable", version="0.1.10")))
        (self.app / updater.MARK).write_text("a" * 40)

    def test_running_app_defers_replacement(self):
        with patch.object(updater, "running", return_value=True):
            updater.publish(self.candidate, "b" * 40)
        self.assertEqual(updater.revision(self.app), "a" * 40)
        self.assertFalse(self.previous.exists())
        with patch.object(updater, "running", return_value=False):
            updater.update()
        self.assertEqual(updater.revision(self.app), "b" * 40)
        metadata = updater.plistlib.loads((self.app / "Contents/Info.plist").read_bytes())
        self.assertEqual(metadata["CFBundleShortVersionString"], "0.1.10")
        self.assertEqual(metadata["CFBundleDisplayName"], "Anche")

    def test_busy_window_keeps_pending_bundle(self):
        with patch.object(updater, "running", return_value=True), patch.object(
                updater, "request_restart", return_value=False):
            updater.publish(self.candidate, "b" * 40)
            updater.apply_pending()
        self.assertEqual(updater.revision(self.app), "a" * 40)
        self.assertEqual(updater.revision(updater.ROOT / "pending"), "b" * 40)

    def test_restart_reopens_only_after_swap(self):
        with patch.object(updater, "running", return_value=True):
            updater.publish(self.candidate, "b" * 40)
        with patch.object(updater, "running", side_effect=[True, False, False]), patch.object(
                updater, "request_restart", return_value=True), patch.object(updater.subprocess, "run") as run:
            updater.apply_pending()
            run.assert_called_once_with(["/usr/bin/open", "-g", str(self.app)], check=True)
        self.assertEqual(updater.revision(self.app), "b" * 40)
        self.assertEqual(updater.revision(self.previous), "a" * 40)

    def test_incomplete_build_keeps_installed_app(self):
        (self.candidate / "Contents/MacOS/launcher").unlink()
        with self.assertRaises(ValueError):
            updater.publish(self.candidate, "b" * 40)
        self.assertEqual(updater.revision(self.app), "a" * 40)

    def test_exchange_and_restore(self):
        with patch.object(updater, "running", return_value=False), patch.object(updater, "unload"):
            updater.publish(self.candidate, "b" * 40)
            self.assertEqual(updater.revision(self.app), "b" * 40)
            self.assertEqual(updater.revision(self.previous), "a" * 40)
            updater.main("rollback")
            self.assertEqual(updater.revision(self.app), "a" * 40)
            self.assertEqual(updater.revision(self.previous), "b" * 40)


if __name__ == "__main__":
    unittest.main()
