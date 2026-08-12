# Chess Ultimate v2 authoritative server

This archive contains the bundled Node 24 server for private Battle and Joker's Gambit rooms.

```bash
npm ci --omit=dev
HOST='127.0.0.1' CHESS_ORIGINS='app://bundle' CHESS_DATA_DIR='/var/lib/chess-ultimate' PORT=8787 npm start
```

Keep `CHESS_DATA_DIR` on persistent storage. The `deploy` directory contains ready-to-edit systemd, environment, and Caddy templates. Replace `chess.example.com`, install the service files, and configure the client with `wss://chess.example.com/v2`. The server binds to localhost by default so the unencrypted port is not exposed directly.
