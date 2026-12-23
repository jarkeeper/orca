# <img src="resources/icon.png" width="40" alt="" /> Jar

Jar is the new name for Orca Lite on Apple Silicon. Group local and remote workers by project, reconnect to persistent tmux terminals and monitor CPU, memory and disk usage. See the [setup and operations guide](deploy/jar/README.md) for pairing, enrollment and Linux build prerequisites.

[Download Jar 0.3.5](https://github.com/jarkeeper/orca/releases/download/lite-v0.3.5/Jar-0.3.5-arm64.dmg) · [SHA-256 checksum](https://github.com/jarkeeper/orca/releases/download/lite-v0.3.5/SHA256SUMS.txt) · [Previous Orca Lite release](https://github.com/jarkeeper/orca/releases/tag/lite-v0.2.2)

## Install on macOS

1. Save the disk image and checksum file in the same folder. In Terminal, switch to that folder and run `shasum -a 256 -c SHA256SUMS.txt`. Continue only if the result says `OK`.
2. Quit Orca Lite and Jar. Open the disk image and drag **Jar** into **Applications**. The apps share a profile. Back up important work before upgrading.
3. Open Jar from Applications. This build is ad hoc signed and has no Apple notarization. If macOS blocks it, review [Apple’s guidance on opening downloaded apps](https://support.apple.com/en-us/102445) before deciding whether to proceed.

Remote workers require a paired Mac and an authorized account. The installer includes no credentials. In Jar 0.3.5, select the stacked **Workers** icon on the left. Open an existing worker or use **+** next to a project to create one. Choose **Local** for this Mac. To add an Ubuntu host, sign in from the circle below Settings, then choose **Computers → Add computer** at the bottom right. The folder beside **Projects** opens local workspaces. Install updates manually.

**Closing the last window or quitting Jar 0.3.5 on Mac stops local terminal jobs.** Remote tmux sessions keep running. Check that the editor says **Saved** before quitting. Unsynced remote edits use plaintext recovery storage in the Jar profile.

## Monitor local agents

Choose **Home** on the left rail for live agent status and local CPU and memory usage. **Usage** shows activity and provider statistics. Choose **Workers** to return to your projects, or use the folder next to Projects for local workspaces.

On macOS, Lite checks for CLI updates at startup and hourly. It updates supported, user-owned standalone installations of Claude Code, Codex and OpenCode between sessions. Custom commands, managed packages and installations requiring administrator access stay manual. Use **Settings → Agents** to turn off CLI updates.

## Start a local workspace

- Choose **Add project**, select a folder or repository, and open a terminal. Run an agent CLI you have already installed and authenticated, such as `codex` or `claude`.
- Use **Settings → Agents** for agent accounts, Chat, MCP servers, and notifications. **Projects & Git** holds Tasks and integrations.
- Use **Remote** to add a server, configure SSH, or pair a phone. Web access remains available. HTTP links open in your system browser.
- To leave jobs running while the Mac is off, run them on an always-on host. For example, connect over SSH, start `tmux new -s work`, and launch an agent there. Detach with Ctrl+B followed by D. Reconnect with `tmux attach -t work`. Configure credentials on the host separately. Lite does not provision VMs or copy your credentials.

## Terminal and appearance

![Terminal settings with the eight navigation categories and managed Oh My Zsh controls](docs/assets/orca-lite-terminal.png)

Lite respects an existing personal [Oh My Zsh](https://github.com/ohmyzsh/ohmyzsh) installation and its update preferences. Otherwise it installs a private copy offline for local Zsh terminals. This copy uses the official Git repository and checks for updates weekly when you open interactive shells. Git and network access are needed for updates. Under **Settings → Terminal**, update immediately or turn off management for new terminals. Lite leaves your home shell configuration files in place.

Choose **System**, **Light**, or **Dark** and a built-in terminal palette under **Appearance**. Lite omits embedded browser tabs and browser commands, bots, scheduled automations, plugins, voice controls, and experimental settings. Shared client and server code remains in this repository. Existing automation records are not scheduled by Lite.

## Build from source

On an Apple Silicon Mac, install Xcode Command Line Tools, Python 3, Rust, Node 24.16 or newer in the 24.x series, pnpm 12.18.0, and Bun 1.5.0.

```sh
git clone https://github.com/jarkeeper/orca.git
cd orca
pnpm install --frozen-lockfile
pnpm -C mobile install --frozen-lockfile
node config/scripts/desktop-distribution/macos/prepare-lite-zsh.mjs
pnpm dev
```

After quitting the development app, run `pnpm run build:mac:lite`. Packaging fetches the pinned Oh My Zsh revision, builds the desktop and web assets, and writes the DMG and `SHA256SUMS.txt` to `dist/lite/`. Run `pnpm check:changed` before pushing.

On ad hoc builds, the standalone macOS terminal host may fail signature validation. Lite can fall back to a daemon launched by the app. Test session recovery before relying on unattended local work.

## Credits

Orca Lite is a fork of [Orca](https://github.com/stablyai/orca) by Lovecast Inc. See the [MIT license](LICENSE). The bundled Oh My Zsh checkout includes its [MIT license](https://github.com/ohmyzsh/ohmyzsh/blob/master/LICENSE.txt).
