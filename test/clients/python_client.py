"""A standard-library Python client, as in the Bitcoin, Monero, Lightning,
Fulcrum, Mempool and Assistant packages: no Origin header.
Usage: python3 python_client.py <router host>
"""
import base64
import json
import os
import socket
import struct
import sys

host = sys.argv[1]
sock = socket.create_connection((host, 8080), timeout=15)
key = base64.b64encode(os.urandom(16)).decode("ascii")
request = (
    "GET /ws HTTP/1.1\r\nHost: %s:8080\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
    "Sec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Protocol: wamp.2.json\r\n\r\n"
) % (host, key)
sock.sendall(request.encode("ascii"))
head = b""
while b"\r\n\r\n" not in head:
    chunk = sock.recv(1)
    if not chunk:
        sys.exit("FAIL Python: the router closed the connection")
    head += chunk
if b" 101 " not in head.split(b"\r\n", 1)[0]:
    sys.exit("FAIL Python: %s" % head.split(b"\r\n", 1)[0].decode())

data = json.dumps([1, "dappnode_admin", {"roles": {"caller": {}}}]).encode()
mask = os.urandom(4)
sock.sendall(bytes([0x81, 0x80 | len(data)]) + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))
b1, length = sock.recv(1, socket.MSG_WAITALL), sock.recv(1, socket.MSG_WAITALL)[0]
if length == 126:
    length = struct.unpack(">H", sock.recv(2, socket.MSG_WAITALL))[0]
answer = json.loads(sock.recv(length, socket.MSG_WAITALL))
if answer[0] != 2:
    sys.exit("FAIL Python: %s" % answer)
print("ok   Python standard library: session")
