"""Package this web app with LG's CLI and strip local account names and build times.

Only the fresh, unsigned CLI result for this project is accepted. No installed
file or package control data is rewritten.
"""
import gzip
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import subprocess
import sys
import tarfile
import tempfile

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / 'build' / 'app'
DIST = ROOT / 'dist'
PARTS = ('debian-binary', 'control.tar.gz', 'data.tar.gz')
FILES = ('addon.json', 'appinfo.json', 'icon.png', 'index.html', 'largeIcon.png')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_ar(blob):
    require(blob[:8] == b'!<arch>\n', 'Invalid IPK header')
    pos, parts = 8, {}
    for name in PARTS:
        h = blob[pos:pos + 60]
        require(len(h) == 60 and h[-2:] == b'`\n', 'Invalid member header')
        require(h[:16].rstrip().rstrip(b'/').decode('ascii') == name, 'Unexpected IPK member')
        size = int(h[48:58])
        pos += 60
        require(0 < size <= len(blob) - pos, 'Invalid member size')
        parts[name] = blob[pos:pos + size]
        pos += size + size % 2
    require(pos == len(blob) and parts[PARTS[0]] == b'2.0\n', 'Unexpected IPK structure')
    return parts


def write_ar(parts):
    out = io.BytesIO(b'')
    out.write(b'!<arch>\n')
    for name in PARTS:
        data = parts[name]
        header = f'{name:<16}{0:<12}{0:<6}{0:<6}100644  {len(data):<10}`\n'
        require(len(header) == 60, 'IPK header overflow')
        out.write(header.encode('ascii') + data)
        if len(data) % 2:
            out.write(b'\n')
    return out.getvalue()


def unpack(part, expected):
    files = {}
    parents = {str(d) for name in expected for d in PurePosixPath(name).parents}
    seen = set()
    with tarfile.open(fileobj=io.BytesIO(part), mode='r:gz') as archive:
        for member in archive:
            name = member.name
            require(name not in seen, 'Duplicate package entry')
            seen.add(name)
            if member.isdir():
                require(name in parents, 'Unexpected directory')
                continue
            require(member.isfile() and name in expected, 'Unexpected file, link or service')
            require(0 <= member.size <= 2_000_000, 'Oversized file in this add-on')
            files[name] = archive.extractfile(member).read()
    require(files.keys() == set(expected), 'Missing package entry')
    return files


def pack(files):
    out = io.BytesIO()
    dirs = {str(d) for name in files for d in PurePosixPath(name).parents if str(d) != '.'}
    with gzip.GzipFile(fileobj=out, mode='wb', mtime=0, compresslevel=9) as gz:
        with tarfile.open(fileobj=gz, mode='w|', format=tarfile.USTAR_FORMAT) as archive:
            for name in sorted(dirs | set(files)):
                info = tarfile.TarInfo(name)
                # webOS 5 rejects tar warnings about epoch timestamps. Keep builds deterministic.
                info.mtime = 1420070400  # 2015-01-01 UTC, as in the catalog's Burn-in check
                if name in dirs:
                    info.type, info.mode = tarfile.DIRTYPE, 0o755
                    archive.addfile(info)
                else:
                    info.size, info.mode = len(files[name]), 0o644
                    archive.addfile(info, io.BytesIO(files[name]))
    return out.getvalue()


def normalize(blob, app_id, version):
    parts = read_ar(blob)
    staged = {'usr/palm/applications/' + app_id + '/' + name: (APP / name).read_bytes()
              for name in FILES}
    metadata = 'usr/palm/packages/' + app_id + '/packageinfo.json'
    control = unpack(parts['control.tar.gz'], {'control'})
    fields = control['control'].decode('utf-8').splitlines()
    require('Package: ' + app_id in fields and 'Version: ' + version in fields, 'Wrong package')
    data = unpack(parts['data.tar.gz'], set(staged) | {metadata})
    require(json.loads(data[metadata]) == dict(id=app_id, app=app_id, version=version),
            'Wrong app or version')
    require(all(data[k] == v for k, v in staged.items()), 'Packaged app differs from build')
    for name, files in [('data.tar.gz', data), ('control.tar.gz', control)]:
        parts[name] = pack(files)
        require(unpack(parts[name], files) == files, 'File bytes changed')
    return write_ar(parts)


def main():
    info = json.loads((APP / 'appinfo.json').read_bytes())
    app_id, version = info['id'], info['version']
    require(app_id == 'com.tvweb.addon.audio-companion-tv', 'Unexpected project')
    require(version == json.loads((ROOT / 'package.json').read_bytes())['version'] and
            all(x.isascii() and x.isdigit() for x in version.split('.')), 'Check package version')
    filename = f'{app_id}_{version}_all.ipk'
    cli = os.getenv('ARES_PACKAGE')
    command = [sys.argv[1], cli] if cli else ['ares-package']
    DIST.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT / 'build') as scratch:
        subprocess.run(command + [str(APP), '-o', scratch], cwd=ROOT, check=True)
        blob = normalize((Path(scratch) / filename).read_bytes(), app_id, version)
    digest = hashlib.sha256(blob).hexdigest()
    (DIST / filename).write_bytes(blob)
    (DIST / 'SHA256SUMS').write_bytes(f'{digest}  {filename}\n'.encode('ascii'))
    print(filename, len(blob), 'bytes', digest)


if __name__ == '__main__':
    main()
