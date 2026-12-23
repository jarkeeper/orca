# Jar remote workers

Jar Core serves a single paired Mac. Jar Host runs on each enrolled Ubuntu
computer and maintains an outbound WebSocket to Core. Core relays terminal
input, output and file operations. Treat both Core and the TLS proxy as
trusted with session contents.

## First session

1. Quit Orca Lite before starting Jar. Both use the same local profile.
   Sign in on the paired Mac. **Local workspaces** opens the previous desktop.
   Relaunch Jar to return to remote workers.
2. Choose **Computers → Add computer**. Enter an existing Ubuntu machine,
   its SSH port and a user with sudo access. Compare the displayed fingerprint
   with the host’s SSH public key fingerprint obtained independently.
   A root connection creates a separate `jar-worker` user.
3. Add a project and use its **+** to name a worker and select an online
   computer. Start the agent CLI in the worker terminal and authenticate it
   on that computer. Jar does not transfer your Mac’s agent or Git credentials.
4. Switch workers or quit Jar to leave jobs running. Closing a terminal with
   **×** stops that session after confirmation. Deleting a worker ends its
   terminals and preserves project files. Rebooting the Ubuntu machine ends
   running processes. Use **Restart shell** to start a new shell.

Workers on one computer share a Unix user and its permissions. Use separate
computers for mutually untrusted jobs. Revoking a computer in Jar blocks
its access to Core. The operator can stop the remaining user service with
`systemctl --user disable --now jar-host` on that computer.

## Build and operate

- Install the Rust targets `x86_64-unknown-linux-musl` and
  `aarch64-unknown-linux-musl` and the matching musl GCC and ar tools.
  Run `pnpm run build:mac:lite` on Apple Silicon to bundle both host binaries.
- Build Core from `server/` with `cargo build --release --locked -p jar-core`
  on Linux. The systemd unit expects the binary in `/usr/local/bin` and a
  private `/var/lib/jar-core` directory owned by `jar-core`.
- Core reads the Argon2id hash in `owner` and the paired P-256 public key
  in `device`. The `jar-core hash` command reads a password from standard
  input. Keep the Mac’s private key outside source control. Existing encrypted profiles
  still require Keychain access. For a newly paired Mac, Jar reads the
  provisioned P-256 key from `~/.config/jar-admin/client.key` in place.
  Keep the directory private (mode 700) and the key owner-only (mode 600).
  Both must belong to the signed-in Mac user. Keep this file in place
  across upgrades. Jar never installs a pairing key from the disk image.
  Restart Core after changing credentials to disconnect existing clients.
- Keep the DNS record proxied. Allow the published Cloudflare ranges on
  ports 80 and 443 and a trusted admin address on port 22. Review these
  rules when the ranges or admin IP change. Use **Full (strict)** with Caddy.
  Check `https://core.usejar.ai/healthz` and `systemctl status jar-core caddy`.
- The daily backup script checks SQLite integrity and retains seven days
  on the same disk. The database contains projects, host registrations and
  health samples. Worker files and running processes stay on their hosts.
