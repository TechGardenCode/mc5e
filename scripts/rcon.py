#!/usr/bin/env python3
"""Minimal Source RCON client (stdlib only).

Usage:
    rcon.py <host> <port> <password> <command...>

Prints the server's response body to stdout and exits 0 on success.
Exits non-zero with an error on stderr if auth or connection fails.

Protocol reference: https://developer.valvesoftware.com/wiki/Source_RCON_Protocol
Minecraft's RCON implementation is a standard Source RCON server.
"""
import socket
import struct
import sys

SERVERDATA_AUTH = 3
SERVERDATA_AUTH_RESPONSE = 2
SERVERDATA_EXECCOMMAND = 2
SERVERDATA_RESPONSE_VALUE = 0


def _send_packet(sock: socket.socket, request_id: int, pkt_type: int, body: str) -> None:
    payload = struct.pack("<ii", request_id, pkt_type) + body.encode("utf-8") + b"\x00\x00"
    sock.sendall(struct.pack("<i", len(payload)) + payload)


def _read_packet(sock: socket.socket):
    length_bytes = _recv_exact(sock, 4)
    (length,) = struct.unpack("<i", length_bytes)
    data = _recv_exact(sock, length)
    request_id, pkt_type = struct.unpack("<ii", data[:8])
    body = data[8:-2].decode("utf-8", errors="replace")
    return request_id, pkt_type, body


def _recv_exact(sock: socket.socket, n: int) -> bytes:
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise ConnectionError("RCON connection closed unexpectedly")
        buf += chunk
    return buf


def rcon_command(host: str, port: int, password: str, command: str, timeout: float = 10.0) -> str:
    with socket.create_connection((host, port), timeout=timeout) as sock:
        sock.settimeout(timeout)

        _send_packet(sock, 1, SERVERDATA_AUTH, password)
        req_id, pkt_type, _body = _read_packet(sock)
        if pkt_type != SERVERDATA_AUTH_RESPONSE or req_id == -1:
            raise PermissionError("RCON authentication failed (bad password?)")

        _send_packet(sock, 2, SERVERDATA_EXECCOMMAND, command)
        _req_id, _pkt_type, body = _read_packet(sock)
        return body


def main() -> int:
    if len(sys.argv) < 5:
        print(f"usage: {sys.argv[0]} <host> <port> <password> <command...>", file=sys.stderr)
        return 2

    host, port_str, password = sys.argv[1], sys.argv[2], sys.argv[3]
    command = " ".join(sys.argv[4:])

    try:
        response = rcon_command(host, int(port_str), password, command)
    except Exception as exc:  # noqa: BLE001 - surface any failure to the caller
        print(f"rcon error: {exc}", file=sys.stderr)
        return 1

    print(response)
    return 0


if __name__ == "__main__":
    sys.exit(main())
