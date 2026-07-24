# Kill the Camera

A playable browser vertical slice for an original ratings-driven dungeon roguelite.

## Current slice

- one hyper-lethal Floor 1 survival arena
- momentum melee, dash, scrap bombs, knockback, and friendly-fire damage
- solid and destructible arena cover
- corrosive floor hazards that damage crawlers and enemies
- three randomized Floor 1 arena layouts
- volatile gas pockets that chain-react with explosives
- scavenger, brute, and ranged enemy behaviors
- a final Compliance Engine guardian that locks extraction
- finite explosives, scrap drops, field crafting, and medical pickups
- reactive audience rating, score, countdown, System AI, and death summary
- room-code links that can be shared and opened from Discord
- responsive keyboard, mouse, and compact-screen presentation

Room links currently provide the join and invite experience. Real-time cross-device
crew synchronization requires a multiplayer session service and is the next network
milestone.

## Run locally

Requires Node.js 22.13 or newer.

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

## Controls

- WASD or arrow keys: move
- mouse: aim
- click: swing pipe
- Space: dash
- Q: drop a scrap bomb
