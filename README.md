# <img src="resources/icon.png" width="40" alt="" /> Orca Lite

Orca Lite is an Apple Silicon Mac app for running coding agents in parallel. Open a folder or Git repository, split terminals, and review changes in the file explorer. Use Chat and Tasks alongside your terminals, or connect to an existing machine over SSH.

[Download v0.2.2 for Apple Silicon](https://github.com/jarkeeper/orca/releases/download/lite-v0.2.2/Orca-Lite-0.2.2-arm64.dmg) · [SHA-256 checksums](https://github.com/jarkeeper/orca/releases/download/lite-v0.2.2/SHA256SUMS.txt) · [Release notes](https://github.com/jarkeeper/orca/releases/tag/lite-v0.2.2)

## Install on macOS

1. Save the disk image and checksum file in the same folder. In Terminal, switch to that folder and run `shasum -a 256 -c SHA256SUMS.txt`. Continue only if the result says `OK`.
2. Quit any running copy of Orca Lite. Open the disk image and drag **Orca Lite** into **Applications**. Replace the previous Lite app if prompted.
3. Open Orca Lite from Applications. This build is ad hoc signed and has no Apple notarization. If macOS blocks it, review [Apple’s guidance on opening downloaded apps](https://support.apple.com/en-us/102445) before deciding whether to proceed.

Install Lite updates manually. Lite uses a separate profile from upstream Orca. Back up important work before upgrading.

## Monitor agents

Choose **Home** on the left rail for live agent status and local CPU and memory usage. **Usage** shows activity and provider statistics. Choose **Workspaces** to return to your terminals.

On macOS, Lite checks for CLI updates at startup and hourly. It updates supported, user-owned standalone installations of Claude Code, Codex and OpenCode between sessions. Custom commands, managed packages and installations requiring administrator access stay manual. Use **Settings → Agents** to turn off CLI updates.

## Start a workspace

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
