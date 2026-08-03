#!/usr/bin/env bash
# mc.sh — start/stop/command interface for the mc5e headless test server.
#
# Usage:
#   scripts/mc.sh start          start the server in the background, wait for RCON
#   scripts/mc.sh stop           stop the server cleanly (via RCON "stop")
#   scripts/mc.sh cmd "<command>"  send one command via RCON, print the response
#   scripts/mc.sh test           run scripts/check_puffish_tree.py, then reload
#                                 and run mc5e:test/run_all; print
#                                 "mc5e: N passed, M failed" and exit 0 iff M == 0
#                                 AND the tree lint passed
#
# Commands sent via `cmd`/`test` do NOT take a leading slash (RCON convention).
#
# `test`'s exit code is the authoritative pass/fail signal (read from the
# mc5e.test.pass/mc5e.test.fail scoreboards) — not the in-game chat output,
# which goes nowhere on a headless server with no players connected.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="$ROOT_DIR/run"
RCON_PY="$ROOT_DIR/scripts/rcon.py"

RCON_HOST="${RCON_HOST:-127.0.0.1}"
RCON_PORT="${RCON_PORT:-25575}"
RCON_PASSWORD="${RCON_PASSWORD:-mc5e}"
START_TIMEOUT="${START_TIMEOUT:-300}" # seconds to wait for RCON to come up

PID_FILE="$RUN_DIR/server.pid"
LOG_FILE="$RUN_DIR/logs/latest.log"
LAUNCH_LOG="$RUN_DIR/logs/launch.log"

rcon_cmd() {
    python3 "$RCON_PY" "$RCON_HOST" "$RCON_PORT" "$RCON_PASSWORD" "$@"
}

is_running() {
    [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null
}

cmd_start() {
    if is_running; then
        echo "mc.sh: server already running (pid $(cat "$PID_FILE"))" >&2
        exit 1
    fi

    mkdir -p "$RUN_DIR/logs"
    : > "$LAUNCH_LOG"

    (
        cd "$RUN_DIR"
        nohup ./run.sh nogui >> "$LAUNCH_LOG" 2>&1 &
        echo $! > "$PID_FILE.shell"
    )

    # run.sh execs java as its final statement without `exec`, so the real
    # server process is a child of the shell pid above. Find it by its
    # unique marker (the unix_args.txt path baked into run.sh) instead of
    # trusting the shell pid directly.
    # run.sh invokes java with a relative @args-file path (relative to $RUN_DIR,
    # its cwd), so match on that relative marker rather than an absolute path.
    local waited=0
    local java_pid=""
    while (( waited < START_TIMEOUT )); do
        java_pid="$(pgrep -f "libraries/net/neoforged/neoforge.*unix_args.txt" | head -n1 || true)"
        [[ -n "$java_pid" ]] && break
        sleep 1
        waited=$((waited + 1))
    done

    if [[ -z "$java_pid" ]]; then
        echo "mc.sh: server process never started within ${START_TIMEOUT}s" >&2
        echo "----- launch log tail -----" >&2
        tail -n 60 "$LAUNCH_LOG" >&2 2>/dev/null || true
        exit 1
    fi
    echo "$java_pid" > "$PID_FILE"

    echo "mc.sh: waiting for RCON on $RCON_HOST:$RCON_PORT (pid $java_pid)..." >&2
    while (( waited < START_TIMEOUT )); do
        if ! kill -0 "$java_pid" 2>/dev/null; then
            echo "mc.sh: server process died while starting" >&2
            echo "----- log tail -----" >&2
            tail -n 80 "$LOG_FILE" >&2 2>/dev/null || tail -n 80 "$LAUNCH_LOG" >&2 2>/dev/null || true
            rm -f "$PID_FILE"
            exit 1
        fi
        if rcon_cmd "list" >/dev/null 2>&1; then
            echo "mc.sh: server is up (pid $java_pid)" >&2
            return 0
        fi
        sleep 2
        waited=$((waited + 2))
    done

    echo "mc.sh: RCON did not become available within ${START_TIMEOUT}s" >&2
    echo "----- log tail -----" >&2
    tail -n 80 "$LOG_FILE" >&2 2>/dev/null || tail -n 80 "$LAUNCH_LOG" >&2 2>/dev/null || true
    exit 1
}

cmd_stop() {
    if ! is_running; then
        echo "mc.sh: server is not running" >&2
        rm -f "$PID_FILE"
        exit 0
    fi

    local pid
    pid="$(cat "$PID_FILE")"

    rcon_cmd "stop" >/dev/null 2>&1 || true

    local waited=0
    while kill -0 "$pid" 2>/dev/null && (( waited < 60 )); do
        sleep 1
        waited=$((waited + 1))
    done

    if kill -0 "$pid" 2>/dev/null; then
        echo "mc.sh: server did not stop gracefully, killing pid $pid" >&2
        kill "$pid" 2>/dev/null || true
        sleep 2
        kill -9 "$pid" 2>/dev/null || true
    fi

    rm -f "$PID_FILE" "$PID_FILE.shell"
    echo "mc.sh: server stopped" >&2
}

cmd_cmd() {
    if [[ $# -lt 1 ]]; then
        echo "usage: mc.sh cmd \"<command>\"" >&2
        exit 2
    fi
    rcon_cmd "$@"
}

cmd_test() {
    echo "--- check_puffish_tree.py (all registered categories) ---"
    local tree_ok=1
    python3 "$ROOT_DIR/scripts/check_puffish_tree.py" || tree_ok=0

    echo "--- reload ---"
    rcon_cmd "reload"
    echo "--- function mc5e:test/run_all ---"
    rcon_cmd "function mc5e:test/run_all"

    # The scoreboards, not the tellraw chat output, are the authoritative
    # result: tellraw @a goes nowhere when no player is connected, but the
    # scores are always real. Parse the first integer out of each response
    # line (format: "$test has <n> [<display name>]").
    local pass_out fail_out passed failed
    pass_out="$(rcon_cmd "scoreboard players get \$test mc5e.test.pass")"
    fail_out="$(rcon_cmd "scoreboard players get \$test mc5e.test.fail")"
    passed="$(grep -oE '[0-9]+' <<<"$pass_out" | head -n1)"
    failed="$(grep -oE '[0-9]+' <<<"$fail_out" | head -n1)"

    if [[ -z "$passed" || -z "$failed" ]]; then
        echo "mc5e: could not parse test results — pass=\"$pass_out\" fail=\"$fail_out\"" >&2
        exit 1
    fi

    echo "mc5e: $passed passed, $failed failed"
    [[ "$failed" -eq 0 && "$tree_ok" -eq 1 ]]
}

case "${1:-}" in
    start) cmd_start ;;
    stop) cmd_stop ;;
    cmd) shift; cmd_cmd "$@" ;;
    test) cmd_test ;;
    *)
        echo "usage: $0 {start|stop|cmd \"<command>\"|test}" >&2
        exit 2
        ;;
esac
