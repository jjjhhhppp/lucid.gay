#!/bin/sh
# sysprovise's installer for a new machine: SETUP.md's steps 1 to 3 in one go.
#   sh install.sh                      fresh: signs in to github, clones sysprovise into a volume
#   sh install.sh --from-backup DIR    from `dev backup`'s two tar files in DIR
# it asks before each step that changes something. needs rootless podman; run it as your user.
# SYSPROVISE_REPO picks the release repo (default jjjhhhppp/sysprovise); SYSPROVISE_DEV=1 also
# clones <repo>-dev around it, for working on sysprovise itself.
set -eu
repo=${SYSPROVISE_REPO:-jjjhhhppp/sysprovise}
fedora=registry.fedoraproject.org/fedora:44
say() { printf '\n== %s\n' "$*"; }
ask() { printf '%s [Y/n] ' "$1"; read -r yn </dev/tty; case $yn in [nN]*) return 1 ;; esac; }
die() { echo "install: $*" >&2; exit 1; }

say "checking podman"
command -v podman >/dev/null || die "podman isn't installed (fedora silverblue and workstation ship it)"
[ "$(id -u)" != 0 ] || die "run it as your own user, not root"
[ "$(podman info --format '{{.Host.Security.Rootless}}' 2>/dev/null)" = true ] || die "podman isn't rootless here"
echo "ok: rootless podman $(podman --version | cut -d' ' -f3)"

if [ "${1:-}" = --from-backup ]; then
  dir=${2:?usage: sh install.sh --from-backup DIR}
  for v in dev-projects dev-home; do
    f=$(ls -t "$dir"/"$v"-*.tar 2>/dev/null | head -1)
    [ -n "$f" ] || die "no $v-<date>.tar in $dir"
    ! podman volume exists "$v" || die "the volume $v already exists: remove it first (podman volume rm $v)"
    say "importing $f into $v"
    ask "import it?" || die "stopped"
    podman volume create "$v" >/dev/null && podman volume import "$v" "$f"
  done
elif podman volume exists dev-projects &&
     podman run --rm -v dev-projects:/p:ro "$fedora" test -d /p/sysprovise/release/.git 2>/dev/null; then
  say "sysprovise is already in the dev-projects volume: skipping the clone"
else
  say "cloning $repo into the dev-projects volume"
  echo "a throwaway fedora container signs in to github (a code to confirm in your browser) and"
  echo "clones the repo. the sign-in is kept in the dev-home volume, so gh in the container has it too."
  ask "go ahead?" || die "stopped"
  podman volume create --ignore dev-projects >/dev/null
  podman volume create --ignore dev-home >/dev/null
  dev=""; [ "${SYSPROVISE_DEV:-}" = 1 ] && dev="gh repo clone $repo-dev /p/sysprovise -- -q &&"
  podman run --rm -it --security-opt label=disable -e HOME=/h -v dev-projects:/p -v dev-home:/h "$fedora" sh -c "
    dnf -yq install git gh >/dev/null && gh auth login --web --git-protocol https &&
    mkdir -p /p/sysprovise && $dev gh repo clone $repo /p/sysprovise/release -- -q &&
    chown -R 1000:1000 /p /h/.config"
fi

say "installing the dev command as ~/.bashrc.d/sysprovise.sh"
mkdir -p "$HOME/.bashrc.d"
tmp=$(mktemp)
podman run --rm -v dev-projects:/p:ro "$fedora" cat /p/sysprovise/release/host/dev.sh >"$tmp"
[ -s "$tmp" ] || die "couldn't read host/dev.sh from the volume"
echo "it's the only thing sysprovise puts on the host: a shell function, $(wc -l <"$tmp") lines."
if ask "read it first?"; then ${PAGER:-less} "$tmp" </dev/tty; fi
ask "install it?" || { rm -f "$tmp"; die "stopped"; }
mv "$tmp" "$HOME/.bashrc.d/sysprovise.sh"
# fedora's ~/.bashrc reads ~/.bashrc.d/; elsewhere a line is added
grep -q 'bashrc.d' "$HOME/.bashrc" 2>/dev/null ||
  { echo '. ~/.bashrc.d/sysprovise.sh' >>"$HOME/.bashrc" && echo "added a line to ~/.bashrc"; }

say "building the image and starting the container (dev update)"
echo "the first build takes a while. it asks for sudo once, for a udev rule that lets the"
echo "container open phones and tablets over usb."
ask "start it?" || { echo "later: open a new terminal and run dev update"; exit 0; }
bash -c '. "$HOME/.bashrc.d/sysprovise.sh" && dev update'

say "done"
cat <<'EOF'
open a new terminal and run: dev
then sign in, once, in a herdr pane (each prints a url for the host's browser):
  claude auth login
  codex login
  opencode auth login      # once per provider
  agy                      # sign in, then /exit
  git config --global user.name "<your name>"
  git config --global user.email "<id>+<login>@users.noreply.github.com"
  rclone config            # optional: a google drive remote named gdrive, for project-archive
then: podman stop dev, and dev again. SETUP.md's step 5 has the checks.
EOF
