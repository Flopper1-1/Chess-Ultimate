# First Moon deployment

Status: **paused**. VMID 146 is stopped with autostart disabled. The installer
is prepared but has not completed its end-to-end deployment verification.

- Proxmox VMID: `146`
- Guest: unprivileged Debian 12 LXC, no nesting
- Address: `10.226.50.10/24` on VLAN 50 (`Public_DMZ`)
- Runtime: Node.js 24 LTS, native systemd service, no Docker
- Administration: Proxmox `pct`; SSH is disabled and masked
- Inbound application access: TCP 8787 from Cloudflared `10.226.7.52` only
- Egress: DNS to `1.1.1.1`, NTP, and public HTTP/HTTPS; all private IPv4 ranges are rejected
- Persistent room data: `/var/lib/chess-ultimate`

The public Cloudflare hostname proxies HTTP/WebSocket traffic to
`http://10.226.50.10:8787`. The Electron client stores the selected `wss://`
endpoint in its existing checked preference file after a successful connection.
