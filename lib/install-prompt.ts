/** The copy-paste prompt for installing VATS with an AI coding agent (homepage and /get-started show the same text). */
export const INSTALL_PROMPT = `Install VATS (Voice Agent Test Simulator) on this machine with Docker Compose.

1. Check that Docker and the Compose plugin are installed (\`docker compose version\`). If they aren't, tell me how to install them for this OS and stop.
2. Clone https://github.com/hny287/vats.git into ./vats and go into that folder.
3. Copy docker/.env.example to docker/.env. Generate POSTGRES_PASSWORD, APP_SECRET and LIVEKIT_API_SECRET with \`openssl rand -hex 32\` and write them into docker/.env. Never print the secrets.
4. Ask me for my domain (or use localhost just to try it) and this server's public IP, then set VATS_DOMAIN and LIVEKIT_NODE_IP. If ports 80 or 443 are already in use, set VATS_HTTP_PORT / VATS_HTTPS_PORT to free ports and tell me.
5. Run: docker compose -f docker/compose.yml --env-file docker/.env up -d --build
6. Wait until \`docker compose -f docker/compose.yml ps\` shows web healthy and migrate exited 0, then check that https://<domain>/api/health answers "ok": true.
7. Tell me to open UDP 50000-50100 and TCP 7881 in the firewall, to back up docker/.env (APP_SECRET encrypts stored keys), and to open https://<domain> and create the admin account.

If anything differs from this, follow docker/README.md in the repository.`;
