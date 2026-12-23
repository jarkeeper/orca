# Jar remote workers

Jar Core serves a single paired Mac. Jar Host runs on each enrolled Ubuntu
computer and maintains an outbound WebSocket to Core. Core relays terminal
input, output and file operations. Treat both Core and the TLS proxy as
trusted with session contents.

## First session

1. Quit Orca Lite before starting Jar. Both use the same local profile.
   Select the stacked **Workers** icon to see your projects. Jar waits for
   you to pick a worker before opening its terminal.
   The folder button beside Projects opens your existing local workspaces.
2. Sign in from the circle below Settings. Open **Computers** at the bottom
   right to see CPU and memory usage. Expand a row for storage and history.
   Choose **Add computer** to enroll a new host.
   Paste an Ubuntu host or `user@host`. Check
   its SSH port and a user with sudo access. Compare the displayed fingerprint
   with the host’s SSH public key fingerprint obtained independently.
   A root connection creates a separate `jar-worker` user.
   You can retry an interrupted installation on a host without workers.
   If the installer finds existing workers, check the previous connection
   in **Computers** before making changes.
3. Select **Workers** in the left rail. Use **+** beside Projects to add a
   project, then **+** beside its name to create a worker. Choose **Local**
   for a named terminal on this Mac, or select an online computer for tmux.
   Start the agent CLI in the worker terminal and authenticate it
   on that computer. Jar does not transfer your Mac’s agent or Git credentials.
4. In the packaged Mac app, quitting or closing the last window stops local
   terminal jobs. Remote tmux sessions keep running. Jar tries to reattach
   after connection loss. The selected worker’s dot pulses while reconnecting.
   Closing a terminal with
   **×** stops that session after confirmation. Deleting a worker ends its
   terminals and preserves project files. Rebooting the Ubuntu machine ends
   running processes. Use **Restart shell** to start a new shell.

Jar’s managed shells use the Oh My Zsh `robbyrussell` theme. The prompt shows
`~` at home. Inside a Git checkout it shows the directory, branch and a `✗`
for uncommitted changes. Existing personal shell settings take priority.

In **Files**, use the pin to set a computer’s default folder on this Mac.
The house button returns to that folder. Unpin there to return to the
remote account’s home directory. **Use for new terminals** sets a separate
override for this worker. Existing shells keep their current directory.

Jar autosaves remote text files up to 1 MiB after a short pause. **Saved**
means the computer acknowledged the write. While changes are pending, Jar
keeps a recovery copy in local profile storage, including the original text.
That storage is plaintext and has a quota. Reopen the worker to reconcile
changes. If the file changed on the computer, autosave pauses. Compare both
versions with **View remote file** and **View my edits**. Confirm **Keep my
edits** to replace the remote version or **Use remote** to discard your draft.
Check **Saved** before quitting, especially after a storage warning.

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
