"""Check the public, versioned offline artifact without unpacking it to disk."""

import base64
import json
import unittest
from hashlib import sha256
from zipfile import ZipFile

from audit_pairs.data import ROOT

BUNDLE = ROOT / "web/public/downloads/audit-pairs-1.0.0.zip"


class DownloadTests(unittest.TestCase):
    def test_release_includes_exactly_the_public_app_practice_and_brief(self):
        checksum = BUNDLE.with_suffix(".zip.sha256").read_text(encoding="ascii").strip()
        self.assertEqual(checksum, sha256(BUNDLE.read_bytes()).hexdigest() + "  " + BUNDLE.name)
        files = {"audit-pairs.html", "audit-pairs-practice.html", "audit-pairs-brief.pdf"}
        with ZipFile(BUNDLE) as archive:
            self.assertCountEqual(archive.namelist(), files | {"SHA256SUMS"})
            manifest = archive.read("SHA256SUMS").decode("ascii").splitlines()
            self.assertCountEqual(
                manifest, [f"{sha256(archive.read(f)).hexdigest()}  {f}" for f in files]
            )
            app = archive.read("audit-pairs.html")
            start = b'<script id="offline-files" type="application/json">'
            self.assertEqual(app.count(start), 1)
            encoded = json.loads(app.split(start)[1].split(b"</script>")[0])
            self.assertEqual(set(encoded), {"practice.html", "brief.pdf"})
            for name, value in encoded.items():
                self.assertEqual(
                    base64.b64decode(value, validate=True), archive.read(f"audit-pairs-{name}")
                )
            self.assertTrue(archive.read("audit-pairs-brief.pdf").startswith(b"%PDF-"))
            self.assertIn(b"Synthetic practice", archive.read("audit-pairs-practice.html"))
