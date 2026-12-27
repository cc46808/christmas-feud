# Christmas Feud

A two-screen Christmas game show built for a family gathering. The host runs the game from a phone. Everyone else sees a full-screen board on the TV, with each answer, point value and strike revealed on cue.

[Play the game](https://christmas-fued-family-game.cc46808.chatgpt.site) · [Build the buzzers](https://github.com/cc46808/christmas-feud-buzzers) · [See the project at Craig Carroll & Co.](https://craigcarroll.co/products#christmas-feud)

![Two answers revealed on the TV with 77 points in the round bank](docs/board.jpg)

## Run a game

1. Create a game on the host device and save the private host link. Use **Prepare** to customize teams, questions, timers and sounds, or start with the included surveys.
2. Open **TV setup** and enter the four-character pairing code at `/display` on a second screen. For a one-computer rehearsal, use two browser windows.
3. Enable sound on the TV. In **Run the show**, introduce the teams, choose the face-off winner and reveal answers as players call them out.

The eight-round game doubles the last four rounds. A third strike opens a steal attempt. After the award, the host can reveal the remaining answers from lowest to highest without changing the score. **Undo** restores the previous game state.

Each team gets its own Fast Money set and two 60-second turns. The first player's results stay hidden during the second turn. The recap brings them back before the second player's reveals. A gold star marks a first-ranked survey match when its points appear.

## Face-off buzzers

I built a [two-button buzzer controller](https://github.com/cc46808/christmas-feud-buzzers) for the live game. When both players buzz in, a ten-LED strip shows who pressed first. Yellow sweeps right to left for Team A, green sweeps left to right for Team B, and amber signals a tie.

The controller works independently. The host selects the winner on the phone in **Run the show**. You can also play without the hardware. The companion repository includes the Arduino firmware, wiring diagrams, tests and 3D-printable case.

## How the two screens work

<table><tr><td width="28%"><img alt="Host controls for the same round on a phone" src="docs/host.png"></td><td>

**React 19 and TypeScript** power the phone controls, the TV board and the printable MC and judges’ guides. The host can rehearse, resume a saved game, import CSV questions, take a break or upload custom audio.

**Vinext** runs the Next.js App Router APIs on Vite. **Cloudflare Workers** handle commands and serve a separate audience view. The board polls for updates. Unrevealed survey answers and host-only questions stay out of its response.

**Cloudflare D1** persists the game. Revision checks and command IDs guard against stale edits and double scoring. **R2** stores optional uploaded sound clips. This repository includes synthesized Web Audio effects and no prerecorded music.

</td></tr></table>

## Run locally

Use Node.js 24 and npm. The local Cloudflare emulator uses a local database and object storage. No cloud account is required for development.

```sh
git clone https://github.com/cc46808/christmas-feud.git
cd christmas-feud
npm ci
npm run db:local
npm run dev
```

Open [the host page](http://localhost:5173/) and [the TV page](http://localhost:5173/display) in separate windows. Local state lives under `.wrangler/state`.

| Command | Purpose |
| --- | --- |
| `npm test` | Exercise round logic, hidden answers, scoring, timers and recovery |
| `npm run typecheck` | Check TypeScript without emitting files |
| `npm run build` | Build the client and Worker |
| `npm start` | Preview the built game on the local Worker runtime |

## Deployment notes

For your own deployment, create a D1 database and an R2 bucket, replace the local placeholder ID and resource names in `wrangler.jsonc`, and keep the `DB` and `BUCKET` bindings. Apply the SQL migrations in `drizzle/` to your database before deploying the production build. Only upload audio you have permission to use.

A host link controls its game. Keep it private. The short TV code is intended for a casual event where the board is public. Use fictional names for public demos.

Built by [Craig Carroll](https://craigcarroll.co/).
