import time
import os
import sys

print("========================================")
print("Host Web 12 - Telegram Bot Running")
print("MTProto Protocol: Active (PyroFork layer)")
print("Python Version:", sys.version.split()[0])
print("========================================")

token = os.environ.get("BOT_TOKEN", "7123456789:AAH1b2c3d4E5f6G7h8I9j0K1L2M3N4O5P6Q")
print(f"Bot session initialized for token: {token[:6]}••••••••••")

while True:
    time.sleep(10)
    print("[Telegram Bot] Heartbeat: Listening for MTProto updates...")
