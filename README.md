# Kings of the Ages

**A free medieval real-time strategy game for desktop browsers.** Start with three villagers, a scout and a handful of sheep. Build a town, choose how to advance through five ages and decide when to open the gates.

**[Play in Browser](https://kota.mindhatch.io/)** · **[Download](https://github.com/DaddioTime/kings-of-the-ages/releases/download/v1.1/Kings-of-the-Ages-v1.1.zip)** · **[Watch Trailer on YouTube](https://youtu.be/YjniWQgNiJY)** · **[Screenshots](#screenshots)**

<a href="https://kota.mindhatch.io/"><img width="49%" src="docs/title.png" alt="Play Kings of the Ages in your browser. The main menu overlooks a riverside town."></a>
<a href="https://youtu.be/YjniWQgNiJY"><img width="49%" src="https://i.ytimg.com/vi/YjniWQgNiJY/maxresdefault.jpg" alt="Watch the official Kings of the Ages gameplay trailer on YouTube"></a>

The browser game loads YouTube only when you choose **Watch trailer**. You can also [download the trailer as an MP4](https://github.com/DaddioTime/kings-of-the-ages/releases/download/v1.1/Kings-of-the-Ages-Trailer.mp4).

## Start a match

Play a single-player match in your desktop browser without an account. To play offline, unzip the download and open **Kings-of-the-Ages.html**. You can also get the [standalone HTML file](../../releases/download/v1.1/Kings-of-the-Ages-v1.1.html) or browse [all v1.1 downloads](../../releases/tag/v1.1).

- **Learn to play** walks you through your first village. Select a villager, right-click a tree to gather wood and build a house when you need more room.
- **New Match** lets you choose from eight landscapes and eleven civilizations, with up to eight realms. Cross rivers on bridges, ferry troops between islands or fight for the openings in a mountain pass.
- **Multiplayer** lets two players command one kingdom in a [self-hosted room](#host-a-shared-realm). One can run the economy while the other defends the gate. Each player has their own view, selection and language.

Choose **English, Deutsch, Français, Italiano or Español** for both text and voices. You can switch during a match in **Settings → Sound & language**.

## Screenshots

Select an image to see it at full size. In the [browser game](https://kota.mindhatch.io/), choose **Screenshots** and use the left and right arrow keys to browse all five scenes.

| Plan your first houses | Bring in the harvest |
| :---: | :---: |
| [![Three villagers beside the town centre with the building menu open](docs/founding.jpg)](docs/founding.jpg?raw=true) | [![A farm selected beside the windmill, with sheep and villagers nearby](docs/harvest.jpg)](docs/harvest.jpg?raw=true) |
| **Command your fleet** | **Defend the gate** |
| [![Two galleys selected beside a busy harbour with the escort and stand ground commands visible](docs/fleet.jpg)](docs/fleet.jpg?raw=true) | [![Blue and red cavalry fight outside the stone gate between two watchtowers](docs/attack.jpg)](docs/attack.jpg?raw=true) |

### Take command at the gate

[![Gatewatch in the Royal Age. Twenty troops stand between two towers behind a continuous stone wall with a central portcullis. A mill, farm, monastery and castle fill the courtyard.](docs/gatewatch.jpg)](docs/gatewatch.jpg?raw=true)

Play this position from the ZIP. Choose **More modes → Load game → Open file** and select [Gatewatch.json](examples/Gatewatch.json) in the **examples** folder. The game starts paused. Press **1** to select the twenty troops, **2** for the gate or **5** for the two siege engines. An enemy outpost lies just beyond the wall.

[First steps and controls](PLAY.md) · Press **F1** for help during play.

## Host a shared realm

The host needs Node.js 22 or newer and the extracted game ZIP. In its folder, run this command on a trusted local network.

```sh
node tools/room.cjs --lan
```

Open the first link yourself. Send only the second link to your guest. Choose **Game mode → Shared realm** and start once both players have joined. Keep the terminal open until you save and finish the match. To test on one computer, omit `--lan` and open the links in separate browser profiles.

## Build from source

You can open `index.html` directly from a checkout. To host a room from source, run the offline build first. All game media are included. No media accounts or API keys are required.

| Command | Result |
| --- | --- |
| `node tools/pack.cjs` | Build the self-contained HTML file. |
| `node tools/web.cjs KOTA-Web` | Write a static site to a new or empty directory. A shared room needs the Node server. |
| `node tests/showcase-browser.cjs chromium KOTA-Web` | Test the gallery, trailer controls and match start locally with Playwright and Chromium. The test substitutes a local page for YouTube. |
| `node --test --test-concurrency=4 tests/*.test.cjs` | Run the simulation, language, save and multiplayer tests. |
| `python3 tools/release.py dist` | Build both ZIPs and the standalone HTML, verify the license notices, test a two-player room from the extracted ZIP and write SHA-256 checksums. |

The [checks](.github/workflows/verify.yml) use Node.js 26 and Python 3, then test the offline game in Chromium. The public release number and the simulation version stored in older save files are independent.

## Reuse

Fork the project, change the rules or build your own maps. The [MIT license](LICENSE) covers the project to the extent of the contributors’ rights. Keep the copyright and license notices with copies. See [NOTICE](NOTICE) for media and the separate SIL Open Font License terms for [Cinzel](assets/fonts/CINZEL-LICENSE.txt) and [Source Sans 3](assets/fonts/SOURCE-LICENSE.txt).
