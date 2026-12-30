# Tareqmafia

A face-to-face Mafia game for 4–20 players with a React interface and a Node.js / Socket.IO server. One phone per person. No accounts, API keys or database.

## Play tonight on the same Wi-Fi

1. Unzip the project on one computer. Install [Node.js 24](https://nodejs.org/) if necessary. On Windows you can now double-click **Play-Windows.cmd** and skip step 2.
2. Open a terminal in the folder containing package.json. Run these commands.

```sh
npm ci
npm run dev
```

3. Keep the terminal open. Open **http://localhost:3000** on the computer, or open the Wi-Fi URL printed by the server on the host’s phone. Create a room, choose a nickname and pick an animal.
4. Friends on the same Wi-Fi scan the QR code. Alternatively they open the **Wi-Fi URL** on their phones, tap **Join room** and enter the six-digit code. Each player needs their own device or browser profile. Regular tabs share a seat.
5. Select the Mafia count and start when everyone is connected. Leave audio on for one device. The host plays too. Make a fresh room for the next game.

The first install downloads dependencies. Once installed and built, use `npm start` to run again. Use `npm run dev` after changing the source. It builds the client once and starts the server.

**If phones cannot connect** — localhost only works on the computer serving the game. Use its Wi-Fi IPv4 address, for example `http://192.168.1.23:3000`. If several adapters appear, choose the Wi-Fi one above the QR code. On Windows, run `ipconfig` and look for the Wi-Fi adapter's IPv4 address. Use a trusted private network where devices can communicate. Guest networks may isolate clients. If the browser cannot share a link over local HTTP, use the QR code or type the address.

## Put the code on GitHub

Create a repository and upload the **extracted contents** of this folder, including package.json, package-lock.json, public, src, server and tests. Leave out node_modules and dist. The included .gitignore handles these if you use Git. Uploading the ZIP alone will not start the app.

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) only serves static files. For internet play connect the GitHub repository to a **Node web service** with HTTPS, WebSocket support and one running instance. Serve the browser and Socket.IO from the same domain. For example, on a Node web host use these settings.

| Setting | Value |
| --- | --- |
| Node | 24 |
| Build | `npm ci --include=dev && npm run build` |
| Start | `npm start` |
| Health check | `/health` |
| Port | Uses the provider's PORT or 3000 |
| Replicas | 1 |

Alternatively, use the Dockerfile at the repository root to build and start one container. If you run a reverse proxy, preserve Host and WebSocket upgrade headers. Share the public HTTPS URL with the group.

## Rules and defaults

- The host chooses one to floor(players / 3) Mafia. There is one King, one Queen and everyone else is a civilian. The 15-second role reveal uses the same palette for all roles. Mafia can see their crew.
- Each night runs Mafia → Queen → King. Every turn lasts 15 seconds, including after the Queen dies. Picks can change until the deadline. Everyone else gets a question from the 212-prompt roast deck. A five-second reveal shows the winner without identifying voters. A tied roast chooses one of the leaders at random. The roast winner has no effect on the game.
- All living Mafia must agree on a non-Mafia target. A split or missing vote means no kill. The Queen can protect herself and repeat a choice. The King can investigate each other player only once. Only the last choice counts. The result appears privately at the end of the turn and stays under My role.
- After the morning story, discuss aloud for 90 seconds. Two-thirds of living players, rounded up, can end the discussion early. Dead players can answer roasts and see every role, but cannot influence the match. Stay silent once out.
- Each anonymous ballot takes 20 seconds. Players can vote for any living player, including themselves, or skip exile. Only totals are public. The leading option wins. A tie triggers one 20-second runoff among tied options, including skip if tied. A second tie or no votes means no exile.
- If the King dies by attack or vote the Mafia immediately win. They also win at parity. If all Mafia are out the city wins. The final screen shows roles and a round history without individual ballots.
- The room creator has no kick, restart or transfer controls. To play again, return to the menu and create another room.

## Practical limits

Refresh the same browser on the same URL to reclaim a seat. The browser stores a private seat token locally. Do not share your browser profile. In the lobby, disconnected guests have 30 seconds to return and the host has two minutes. During play, timers keep running even if a phone disconnects. An absent Mafia member can block consensus. Leaving deliberately clears your access. If everyone disconnects, the room expires after about 15 minutes.

Room state lives in one server process. Restarting, redeploying or sleeping the service can end a match. This is designed for private friend groups. A room code is an invitation, not strong authentication. Before running a large public service add abuse protection and persistent room storage. Narration uses the browser's English speech voice when available. Some browsers require tapping the sound control after reconnecting. Public stories use the names you type.

## Code and tests

Run `npm test` for game-rule tests and a 20-client Socket.IO integration test. The production build command is `npm run build`.

- `server/game.js` owns timing, roles, actions, votes, win conditions and each player's private view.
- `server/index.js` serves the React build and handles rooms and reconnection.
- `server/writing.js` contains original stories and roast questions.
- `src/main.jsx` and `src/style.css` define the player interface.
- `public/` includes the original illustrated backgrounds, animal sprites, texture and game sound. Font licenses are included at the project root.
