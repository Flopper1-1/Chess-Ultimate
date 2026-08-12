# Chess Ultimate v2 authoritative server

This archive contains the bundled Node 24 server for private Battle and Joker's Gambit rooms.

```bash
npm ci --omit=dev
CHESS_ORIGINS='app://bundle' CHESS_DATA_DIR='/var/lib/chess-ultimate' PORT=8787 npm start
```

Keep `CHESS_DATA_DIR` on persistent storage. Put port 8787 behind a TLS reverse proxy, forward `/v2` as WebSocket traffic, and use `/health` for supervision. Configure the client with the resulting `wss://` URL. Do not expose the unencrypted port directly to the internet.
