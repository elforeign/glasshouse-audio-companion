# Build and verify Audio Companion TV

The only installable component is the web app `com.tvweb.addon.audio-companion-tv`. No Glasshouse source changes, signing keys, TV connection or receiver are needed to run the local tests.

## Automated checks

[GitHub Actions](https://github.com/elforeign/glasshouse-audio-companion/actions/workflows/checks.yml) runs the simulated overlay tests and builds the IPK twice to verify its checksum. The workflow uses read-only repository permissions and publishes no files or releases. A successful run covers the simulator and packaging. Physical playback needs a separate check.

## Rebuild from source

The reference build used Node.js 24, Python 3.12 and the LG webOS CLI 3.2.6. The lockfile pins the test parser and Playwright Core. Use a clean checkout and a matching Chromium. The first two steps may need internet access to fetch the development tools.

```sh
npm ci --ignore-scripts
npx --no-install playwright-core install chromium
npm test
```

The tests check ES5 syntax, the page’s content security policy, network requests, track advice, clock behaviour, remote and pointer input, hidden windows, failures and relaunches. Browser requests are intercepted with simulated responses. The screenshots in `examples/` show simulated data. The test run writes captures to `test-results/`.

Install LG’s `@webos-tools/cli@3.2.6` separately and put `ares-package` on your executable path. Alternatively set `ARES_PACKAGE` to the absolute path of that CLI’s `bin/ares-package.js`. Use `PYTHON` to select a Python 3 executable if the default `python3` is unavailable.

```sh
npm run build
python3 -B test/package_test.py
(cd dist && shasum -a 256 -c SHA256SUMS)
```

On Linux, `sha256sum -c SHA256SUMS` also works inside `dist/`. The build writes a self-contained page into `build/app/`. The script and style hashes in that page are generated from the included code. If you edit a source file, rebuild the page before testing.

LG’s packager generates the unsigned IPK in a temporary directory. `tools/package_ipk.py` accepts the expected control file, package metadata and five app files. It checks their identity, removes local user and group names and fixes the archive order, modes and timestamps. Every file inside is checked again for identical bytes. Compare the final SHA-256 of the file you intend to ship. Compression libraries can vary across platforms.

The checked-in PNGs need no build step. To recreate just the artwork, run `python3 tools/icon.py` with Pillow 13.0.0 from the project root. This replaces both PNGs in `app/`.

## Check a host checkout

From this repository, give the test one or more paths to local Glasshouse checkouts with their own development dependencies available.

```sh
node test/host.cjs ../glasshouse
```

The test reads the package through the host’s installer checks. It verifies the manifest, actions, default settings and empty permissions. On a host with source-change notifications it also verifies that a control fixture receives the launches while this overlay stays closed. All state is temporary.

## Review before distribution

* Use the [Glasshouse add-on guide](https://github.com/rorygallagher2024/glasshouse/blob/main/docs/development/WRITING-ADDONS.md) and [catalog submission rules](https://github.com/rorygallagher2024/glasshouse-catalog#submitting). Check the host has the [ARC read fix](https://github.com/rorygallagher2024/glasshouse/pull/2699) before hardware testing.
* The catalog inspector may flag network APIs and `window.PalmSystem`. The three GETs in `app/panel.js` all use the host’s local port. The webOS property supplies the requested tab at launch. No native service or background listener is included.
* On a test TV, check the exact IPK over moving video. Verify uninterrupted playback, details, a pinned comparison, incomplete fields, Back and a subsequent input change. Stop if the audio route changes. A simulator cannot establish those results.
* Match the version to the tagged source, attach the tested IPK and the MIT license notice to the release, verify the downloaded file and submit the metadata with the verified host minimum and SHA-256. Keep the IPK out of the catalog repository.
