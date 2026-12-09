# Our Childhood – Digital Cultural Games Archive

A mobile-first digital cultural archive dedicated to documenting and preserving Coloured childhood games, traditions, house rules.

## Current Archive Scope

- **Published Games**:
  - **Sevens** (`/games/sevens`, `OC-001`) — Documenting the 54-card deck (52 cards + 2 Jokers), 7-card and 11-card starting hand variations, matching sets, consecutive runs, Joker replacement rules, and open questions requiring community confirmation.
  - **Porridge / Sekaku** (`/games/porridge`, `OC-002`) — Documenting the South African face-down circle card game with Same-Suit Porridge and Highest-Colour house-rule variations, side-by-side rules comparison, and open community questions.
  - **Red or Black / The Four Questions** (`/games/red-or-black`, `OC-003`) — Documenting the four-question card-guessing game (Colour, Higher or Lower, Inside or Outside, Suit) with Four Questions Challenge and House Rule – Card Collection variations, worked card examples, and open community questions.
  - **Go Fish** (`/games/go-fish`, `OC-004`) — Documenting the multiplayer book-collecting card game, dealing rules, asking for ranks, drawing from the fish pond, empty-hand rules, worked three-player example, and household variations.
  - **OMO** (`/games/omo`, `OC-005`) — Documenting the grid-based O and M word-building game, placement and letter-reuse rules, horizontal/vertical/diagonal OMO scoring, bonus turn mechanics, and digital responsiveness considerations.
  - **7½ (Seven and a Half)** (`/games/seven-and-a-half`, `OC-006`) — Documenting the 40-card banking game (8s, 9s, 10s removed), Ace = 1, 2–7 = face value, J/Q/K = ½, Hit/Stand turns against the dealer, immediate bust forfeiture, banker takeover on exact 7½, and optional house variations.
  - **Donkey** (`/games/donkey`, `OC-007`) — Documenting the fast-paced 52-card matching and reaction game (Four of a Kind or Same Suit sets), 3–4 player passing chains, special 2-player exchange rules, Sneak Freeze hand-down reaction challenges, and `D → O → N → K → E → Y` elimination scoring.
- **Interactive Experiences**:
  - **Learn to Play Sevens** (`/games/sevens/learn`) — 7-lesson interactive tutorial with card examples, instant quiz feedback, and live set-validation practice.
  - **Play Sevens** (`/games/sevens/play`) — Mobile-first playable 2–4 player Sevens supporting Draw Pile or top Discard Pile drawing, differentiated shading for newly drawn cards, selectable **Everyday Classic** (multi-pip) or **Archival Minimal** card textures, live bot move telegraphing, 7-card and 11-card hands, Pass and Play with optional bot opponents and turn-privacy screens, deterministic bots, persistent on-table victory standings, post-game step-by-step match replay revealing bots' cards, and configurable unresolved house rules.
  - **Play Porridge (Sekaku)** (`/games/porridge/play`) — Interactive 52-card circular game supporting Play Against Bots, Pass and Play with full-screen privacy handovers, Mixed Human + Bot tables, custom turn-order/sequence layout, immediate single-tap card reveal, Same-Suit and Highest-Colour rule variations, configurable Ace ranking, and persistent in-game victory standings.
  - **Play Red or Black** (`/games/red-or-black/play`) — Interactive 2–4 player Four Questions Challenge & Card Collection House Rule game reusing shared multiplayer setup, Pass and Play privacy handovers, Mixed Human + Bot seats, Easy/Normal/Hard AI bots, distinct Questioner vs Answering Player tracking, and in-game victory standings.
  - **Play Go Fish** (`/games/go-fish/play`) — Interactive 2–4 player 52-card Go Fish reusing shared multiplayer setup, Pass and Play privacy handovers, Mixed Human + Bot seats, Easy/Normal/Hard memory-and-probability AI bots, automatic four-card book collection, empty-hand refills, stalemate detection, and in-game victory standings.
  - **Play OMO** (`/games/omo/play`) — Interactive 2–4 player grid-based O and M word-building game reusing shared multiplayer setup, Pass and Play handovers, Mixed Human + Bot seats, viewport-adaptive grid dimensions, Easy/Normal/Hard bots with bonus-turn-aware lookahead, letter reuse, multi-OMO scoring, and in-game victory standings.
  - **Play 7½ (Seven and a Half)** (`/games/seven-and-a-half/play`) — Interactive 2–6 player 40-card banking game reusing shared multiplayer setup (`maxPlayers = 6`), Pass and Play privacy handovers, Easy/Normal/Hard unseen-deck EV bots (as Player and Dealer), Virtual Chips & Casual modes, optional deck cut, banker takeover on 7½, and optional Natural 7½, Wild Card, and Pair of Sevens rules.
  - **Play Donkey** (`/games/donkey/play`) — Interactive 2–4 player 52-card Donkey reusing shared multiplayer setup (`maxPlayers = 4`), Pass and Play privacy handovers, Mixed Human + Bot tables, Easy/Normal/Hard bots with difficulty-scaled reaction timing, Four of a Kind / Same Suit sets, automatic stock recycling, Sneak Freeze reaction countdowns, and `D-O-N-K-E-Y` trackers.
- **Core Routes**:
  - `/` – Archive homepage and introduction
  - `/games` – Searchable, category-filtered Games Library
  - `/games/:slug` – Reusable game documentation template (`/games/sevens`, `/games/porridge`, `/games/red-or-black`, `/games/go-fish`, `/games/omo`, `/games/seven-and-a-half`, `/games/donkey`)
  - `/games/sevens/learn` – Interactive Sevens tutorial
  - `/games/sevens/play` – Playable Sevens card game
  - `/games/porridge/play` – Playable Porridge (Sekaku) card game
  - `/games/red-or-black/play` – Playable Red or Black (The Four Questions) card game
  - `/games/go-fish/play` – Playable Go Fish card game
  - `/games/omo/play` – Playable OMO grid word-building game
  - `/games/seven-and-a-half/play` – Playable 7½ (Seven and a Half) card game
  - `/games/donkey/play` – Playable Donkey card game
  - `/about` – Project purpose and cultural preservation principles
  - `/contribute` – How visitors can contribute games, corrections, variations, and memories

## Cultural Principles

- Never assume every household or community plays a game the same way.
- Support variations and house rules side by side.
- Never fabricate historical claims or rule answers; clearly distinguish documented versions, community recollections, and unresolved questions.

## Local Development

```bash
# Install dependencies
npm install

# Start development server on port 3000
npm run dev

# Run automated game engine tests
npm test

# Type-check with TypeScript
npm run lint

# Build production bundle
npm run build
```

## Adding a Game

See [`src/content/README.md`](src/content/README.md), [`src/games/sevens/README.md`](src/games/sevens/README.md), and [`architecture.md`](architecture.md) for the data-driven content model and game engine structure.

## Deployment (Vercel)

This application builds to a static Vite SPA (`npm run build` -> `dist/`) and includes `vercel.json` to rewrite all client-side routes (`/games/sevens`, `/games/sevens/learn`, `/games/sevens/play`, `/about`, `/contribute`) to `index.html`.
