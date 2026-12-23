#!/bin/bash
set -euo pipefail
umask 077
cd "$1"
sha256sum -c SHA256SUMS
source /etc/os-release
[[ "$ID" = ubuntu ]] || { echo 'Ubuntu required'; exit 1; }
base="$HOME/.local/share/jar-host"
mkdir -p "$base/workers" "$HOME/.local/bin"
chmod 700 "$base"
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
for i in {1..15}; do
  [[ -S "$XDG_RUNTIME_DIR/bus" ]] && break
  sleep 1
done
[[ -S "$XDG_RUNTIME_DIR/bus" ]] || { echo 'User service manager unavailable. Check loginctl linger and dbus-user-session.' >&2; exit 1; }
existing=$(find "$base/workers" -mindepth 1 -print -quit)
if [[ -s "$base/key" && -n "$existing" ]]; then
  echo 'Jar Host has existing workers. Reconnect from Computers before trying to enroll again.' >&2
  exit 1
fi
if [[ ! -e "$HOME/.oh-my-zsh/oh-my-zsh.sh" ]] && ! grep -Eq '^[^#]*oh-my-zsh.sh' "${ZDOTDIR:-$HOME}/.zshrc" 2>/dev/null; then
  if [[ ! -f "$base/profile/oh-my-zsh/oh-my-zsh.sh" ]]; then
    mkdir -p "$base/profile"
    git clone --quiet --depth 1 https://github.com/ohmyzsh/ohmyzsh.git "$base/profile/oh-my-zsh"
  fi
  cat >"$base/profile/.zshrc" <<'ZSH'
unset ZDOTDIR
[[ ! -r "$HOME/.zshrc" ]] || source "$HOME/.zshrc"
if ! (( $+functions[omz] )); then
  export ZSH="$HOME/.local/share/jar-host/profile/oh-my-zsh"
  ZSH_THEME=robbyrussell
  plugins=(git)
  zstyle ':omz:update' mode auto
  zstyle ':omz:update' frequency 7
  zstyle ':omz:update' verbose minimal
  source "$ZSH/oh-my-zsh.sh"
fi
ZSH
  for rc in .zshenv .zprofile .zlogin; do
    printf '[[ ! -r "$HOME/%s" ]] || source "$HOME/%s"\n' "$rc" "$rc" >"$base/profile/$rc"
  done
fi
install -m 700 jar-host "$HOME/.local/bin/jar-host.next"
mv "$HOME/.local/bin/jar-host.next" "$HOME/.local/bin/jar-host"
install -D -m 600 jar-host.service "$HOME/.config/systemd/user/jar-host.service"
install -m 600 enroll "$base/enroll"
systemctl --user daemon-reload
systemctl --user enable jar-host
systemctl --user restart jar-host
for i in {1..30}; do
  if [[ ! -e "$base/enroll" ]]; then echo "Jar Host connected"; exit 0; fi
  sleep 1
done
echo 'Jar Host could not reach Core. Check HTTPS access.'
exit 1
