# Audio Companion TV

[Version 0.1.1](https://github.com/elforeign/glasshouse-audio-companion/releases/tag/v0.1.1) fixes package timestamps for webOS 5. The TV checks below used 0.1.0.

**[Version 0.1.0](https://github.com/elforeign/glasshouse-audio-companion/releases/tag/v0.1.0)** · Tested on an LG C9 with Glasshouse 0.197.0 over YouTube. The screenshots use simulated data.

[Español](README.es.md) · [Build and test](BUILDING.md) · [Catalog proposal](https://github.com/rorygallagher2024/glasshouse-catalog/issues/59)

**How did changing the soundtrack affect what the TV received?** Open this Glasshouse overlay during playback, pin a reading and compare the next track. Audio Companion shows the TV’s readings. For the format that reached your soundbar, check its **Audio In** display.

![Signal panel showing simulated PCM, six channels and eARC](examples/signal.png)

## Using the overlay

Use Glasshouse **0.198.0 or later**, add-on API level 2 or later and port 8080. In 0.197.0, reading audio details can briefly interrupt Dolby Digital Plus playback. Some apps and TV models report only the output. If the startup label stays on screen, press **OK** once.

After installation, open **Audio Companion TV** from **Apps → Add-ons** or assign it to a free shortcut in Glasshouse. Press **OK** on the small card for details. On the tab row, use **Left** and **Right** to change views. Use **Down** to reach the buttons and **OK** to select one. **Back** closes the overlay. The pointer and keyboard work too.

1. **Signal** shows the source codec, channel count and sample rate where available. HDMI ARC can be the name of the selected output even when the TV reports an eARC link.
2. **Compare** keeps a reading in memory. Choose **Pin reading**, change the soundtrack on your player, then choose **Refresh** or wait for the next sample. Arrows mark changes between two known values. A dash means the TV omitted a value. Closing, hiding or relaunching the overlay clears the reading.
3. **Check track** compares the soundtrack you select with the reported signal. For example, a player can decode a DTS disc into PCM before sending it to the TV. Eight channels can include silence or duplicated audio. Confirm the channel layout by listening. Some TVs omit the Atmos flag.

![Simulated comparison of two soundtracks](examples/compare.png)

The compact card closes after 15 seconds by default. Choose 8, 15 or 30 seconds in Glasshouse. Details close after 60 seconds of inactivity. You can also choose the top corner, turn off automatic refresh or select English or Spanish. Source names may follow the TV’s language.

## What it reads

The overlay only sends GET requests to `http://localhost:8080` on the TV. Glasshouse stores your display preferences. The overlay keeps no history, uses no external services, scans no network, captures no audio or video, and requests no extra add-on permissions. Opening it never sends a command to change volume, audio routing or player settings.

| Read on the TV | Purpose |
| --- | --- |
| `/api/addons/settings?id=audio-companion-tv` | Display preferences at launch |
| `/api/audio/now` | What the TV reports receiving and sending |
| `/api/signal` | Input name in Details |

Automatic refresh waits at least five seconds after a completed reading, backs off on errors and stops when the overlay closes. If the panel says **Offline**, check that Glasshouse is running on port 8080. A missing codec or channel count can also mean that the current app does not expose it. Try a different track or compare the player’s output with the receiver’s display.

## License

The source, documentation and original icons are available under the [MIT License](LICENSE). Include the license notice when distributing the app.
