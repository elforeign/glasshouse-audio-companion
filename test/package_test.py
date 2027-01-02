"""Check the actual release artifact after npm run build."""
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import package_ipk as ipk

META = json.loads((ipk.APP / 'appinfo.json').read_bytes())
APP_ID = META['id']
VERSION = META['version']
PREFIX = 'usr/palm/applications/' + APP_ID + '/'
PACKAGE = 'usr/palm/packages/' + APP_ID + '/packageinfo.json'
FILENAME = f'{APP_ID}_{VERSION}_all.ipk'


class PackageTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.blob = (ipk.DIST / FILENAME).read_bytes()
        cls.parts = ipk.read_ar(cls.blob)
        cls.data = ipk.unpack(cls.parts['data.tar.gz'],
                              {PREFIX + name for name in ipk.FILES} | {PACKAGE})

    def test_manifest_and_checksum(self):
        digest = hashlib.sha256(self.blob).hexdigest()
        self.assertEqual((ipk.DIST / 'SHA256SUMS').read_text(), f'{digest}  {FILENAME}\n')
        self.assertEqual(APP_ID, 'com.tvweb.addon.audio-companion-tv')
        self.assertEqual(json.loads(self.data[PACKAGE]),
                         {'id': APP_ID, 'app': APP_ID, 'version': VERSION})
        self.assertEqual(META['requiredACG'], [])
        self.assertEqual(json.loads(self.data[PREFIX + 'addon.json']).get('permissions', []), [])
        for name in ipk.FILES:
            self.assertEqual(self.data[PREFIX + name], (ipk.APP / name).read_bytes())

    def test_neutral_headers(self):
        pos = 8
        for part, data in self.parts.items():
            header = self.blob[pos:pos+60]
            for start, end in [(16, 28), (28, 34), (34, 40)]:
                self.assertEqual(int(header[start:end]), 0)
            pos += 60 + len(data) + len(data) % 2
            if part.endswith('.tar.gz'):
                self.assertEqual(data[3:8], bytes(5))
                with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
                    for entry in archive:
                        self.assertFalse(entry.pax_headers)
                        self.assertEqual((entry.uid, entry.gid, entry.mtime), (0, 0, 1420070400))
                        self.assertEqual((entry.uname, entry.gname), ('', ''))
                        self.assertEqual(entry.mode, 0o755 if entry.isdir() else 0o644)
        self.assertEqual(pos, len(self.blob))

    def test_rebuild_with_different_header_and_order(self):
        self.assertEqual(ipk.normalize(self.blob, APP_ID, VERSION), self.blob)
        out = io.BytesIO()
        with tarfile.open(fileobj=out, mode='w:gz') as archive:
            for name, data in reversed(list(self.data.items())):
                item = tarfile.TarInfo(name)
                item.uname, item.gname = 'fixture-user', 'fixture-group'
                item.uid, item.gid, item.mtime, item.size = 123, 456, 987654321, len(data)
                archive.addfile(item, io.BytesIO(data))
        alternate = ipk.write_ar({**self.parts, 'data.tar.gz': out.getvalue()})
        self.assertNotEqual(alternate, self.blob)
        self.assertEqual(ipk.normalize(alternate, APP_ID, VERSION), self.blob)

    def test_unexpected_files(self):
        for key, name in [('control.tar.gz', 'postinst'), ('data.tar.gz', PREFIX + 'extra')]:
            with self.subTest(name=name):
                files = self.data if key == 'data.tar.gz' else ipk.unpack(self.parts[key], {'control'})
                candidate = ipk.write_ar({**self.parts, key: ipk.pack({**files, name: b'extra'})})
                with self.assertRaisesRegex(ValueError, 'Unexpected file'):
                    ipk.normalize(candidate, APP_ID, VERSION)

    def test_changed_or_missing_files(self):
        for change in ('remove', 'modify'):
            data = self.data.copy()
            if change == 'remove':
                del data[PREFIX + 'icon.png']
            else:
                data[PREFIX + 'index.html'] = b'wrong page'
            candidate = ipk.write_ar({**self.parts, 'data.tar.gz': ipk.pack(data)})
            with self.assertRaises(ValueError):
                ipk.normalize(candidate, APP_ID, VERSION)

    def test_version(self):
        with self.assertRaisesRegex(ValueError, 'Wrong package'):
            ipk.normalize(self.blob, APP_ID, '0.0.0-test')

    def test_truncated_or_extra_members(self):
        for invalid in (b'', self.blob[:-1], self.blob + b'x'):
            with self.assertRaises(ValueError):
                ipk.read_ar(invalid)


if __name__ == '__main__':
    unittest.main()
