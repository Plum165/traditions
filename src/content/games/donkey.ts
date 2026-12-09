import type { Game } from '../../types/game';

export const donkeyGame: Game = {
  id: 'game-donkey',
  slug: 'donkey',
  accessionCode: 'OC-007',
  name: 'Donkey',
  alternativeNames: ['Pig', 'Spoons (Card-Only Variant)'],
  category: 'Card Games',
  secondaryCategories: ['Group Games', 'Indoor Games'],
  shortSummary:
    'A fast-paced 52-card passing and reaction game where players exchange cards to collect four matching cards, quietly place their hand face-down for a Sneak Freeze, and race to avoid earning the letters D-O-N-K-E-Y.',
  description:
    'Played with one standard 52-card deck (no Jokers) among 2–4 players, Donkey combines rapid card exchanges with sharp table observation. Completing four matching cards triggers a quiet Sneak Freeze—every opponent must spot it and place their hand down immediately, while the last player to react earns the next letter of D-O-N-K-E-Y.',
  coverImage: {
    src: '/src/assets/images/donkey_four_kings_cards_1796801347497.jpg',
    alt: 'Four Kings arranged beside a face-down 52-card deck and pencil scorecard on a warm oak tabletop',
    caption:
      'Illustrative photograph: A completed four-of-a-kind set of Kings beside the stock pile and letter scorecard. Not an archival family photograph.',
    isIllustrative: true,
  },
  status: 'published',
  featured: true,
  playerCount: '2–4 players (supports Humans, Bots, and Pass-and-Play)',
  equipment: [
    'One standard 52-card playing deck (no Jokers)',
    'A flat playing surface within easy reach of every player',
    'Paper and pencil (or digital letter tracker) for D-O-N-K-E-Y',
  ],
  difficulty: 'Easy to learn',
  duration: '10–20 minutes per match',
  spaceRequired: 'Flat tabletop or stoep table',
  objective:
    'Collect four matching cards before the other players, quietly place your hand face-down on the table, and avoid being the last player to notice and react—the first player to spell all six letters of D-O-N-K-E-Y loses.',
  setup: [
    {
      type: 'paragraph',
      text: 'Remove any Jokers so the deck contains exactly 52 standard cards (13 ranks across Hearts, Diamonds, Clubs, and Spades). Agree before dealing whether a winning set requires Four of a Kind (standard) or Four of the Same Suit.',
    },
    {
      type: 'ordered-list',
      items: [
        {
          title: 'Deal 4 cards to every player',
          text: 'Choose a dealer, shuffle thoroughly, and deal 4 cards face-down to each player. Keep hands private throughout passing.',
        },
        {
          title: 'Form the central Stock and Discard areas',
          text: 'Place all remaining undealt cards face-down in the centre as the Stock Pile, leaving room beside it for the Discard Pile. If the Stock Pile runs out later, shuffle the Discard Pile to form a fresh Stock Pile.',
        },
        {
          title: 'Check opening hands',
          text: 'In the rare case that a player is dealt four matching cards immediately, they may place their hand face-down straight away to start the first Sneak Freeze.',
        },
      ],
    },
  ],
  sections: [
    {
      id: 'how-to-play',
      title: 'How Card Exchanges Work (3–4 Players vs 2 Players)',
      verification: 'documented-version',
      blocks: [
        {
          type: 'paragraph',
          text: 'During active play, every player normally holds 4 cards until a card enters the exchange cycle. Passing immediately halts if any player completes four matching cards.',
        },
        {
          type: 'ordered-list',
          items: [
            {
              title: 'Standard 3–4 Player Passing Chain',
              text: 'The dealer draws 1 card from the Stock Pile (holding 5), chooses 1 unwanted card, and passes it face-down to the next player in turn direction. Each player in turn accepts the passed card, chooses 1 card to pass forward face-down, and the final player in the chain discards 1 card face-up into the Discard Pile before the next cycle begins.',
            },
            {
              title: 'Special 2-Player Exchange Cycle',
              text: 'With only two players, the active player draws 1 card from the Stock Pile, passes 1 card face-down to their opponent, receives 1 card back from the opponent, and then discards 1 card to the Discard Pile. After that discard, the opponent takes the lead on the next draw cycle.',
            },
          ],
        },
        {
          type: 'card-example',
          title: 'Winning Matching Set Example (Four of a Kind)',
          description:
            'Under the default rule, collecting all four cards of any single rank completes your set immediately—even if you currently hold 5 cards when drawing or receiving the 4th match.',
          cards: [
            { rank: 'K', suit: 'spades', label: 'K♠', highlight: true },
            { rank: 'K', suit: 'hearts', label: 'K♥', highlight: true },
            { rank: 'K', suit: 'diamonds', label: 'K♦', highlight: true },
            { rank: 'K', suit: 'clubs', label: 'K♣', highlight: true },
          ],
          caption: 'Fig. 1 — Four Kings form a completed set ready for a Sneak Freeze.',
        },
      ],
    },
    {
      id: 'sneak-freeze',
      title: 'The Sneak Freeze & Reaction Challenge',
      verification: 'documented-version',
      blocks: [
        {
          type: 'paragraph',
          text: 'Unlike loud shouting games, Donkey rewards quiet observation. As soon as a player holds four matching cards (automatically discarding a 5th odd card if needed), they place their hand face-down on the table without announcing it.',
        },
        {
          type: 'callout',
          variant: 'warning',
          title: 'Watch the Table — Not Just Your Hand',
          text: 'The moment another player notices the Sneak Freeze, they place their own hand face-down as fast as possible. In 3–4 player games, the last player to place their hand down loses the round. In 2-player games, the defender avoids a letter if they react within the reaction window, and earns a letter only if they miss it.',
        },
      ],
    },
    {
      id: 'donkey-scoring',
      title: 'D → O → N → K → E → Y Elimination & Next Round',
      verification: 'documented-version',
      blocks: [
        {
          type: 'table',
          caption: 'Penalty letter progression across lost rounds',
          headers: ['Round Losses', 'Letters Accumulated', 'Status'],
          rows: [
            ['0 losses', '—', 'Safe'],
            ['1st loss', 'D', '1 / 6'],
            ['2nd loss', 'D – O', '2 / 6'],
            ['3rd loss', 'D – O – N', '3 / 6'],
            ['4th loss', 'D – O – N – K', '4 / 6'],
            ['5th loss', 'D – O – N – K – E', 'One loss from elimination'],
            ['6th loss', 'D – O – N – K – E – Y', 'Named the Donkey — Game Over'],
          ],
        },
        {
          type: 'paragraph',
          text: 'If nobody has completed all six letters after a round ends, gather all 52 cards, pass the deal to the next player, shuffle, and deal 4 fresh cards each. The first player to spell DONKEY loses the match overall, and all remaining players win.',
        },
      ],
    },
  ],
  variations: [
    {
      id: 'same-suit-set',
      name: 'Four of the Same Suit (House Rule)',
      summary: 'Allows players to win a round with any four cards of the same suit (e.g., 4 Hearts) rather than four of the same rank.',
      verification: 'documented-version',
      details: [
        'Selectable directly on the Donkey setup screen before Round 1.',
        'Speeds up rounds because 13 cards exist per suit instead of 4 per rank.',
      ],
    },
    {
      id: 'reaction-window-tuning',
      name: 'Fast vs Relaxed Reaction Windows',
      summary: 'Adjusts the digital Sneak Freeze reaction window (3s, 5s, or 7s) to match casual family tables or fast reflex rounds.',
      verification: 'documented-version',
      details: [
        'Standard reaction window defaults to 5 seconds; bots scale their reaction speed by Easy, Normal, or Hard difficulty.',
      ],
    },
  ],
  culturalNotes: [
    {
      title: 'Stoep & Kitchen Table Reflex Classic',
      text: 'Donkey tests peripheral vision as much as card sense—experienced players quietly keep their eyes raised between passes so they catch the very first hand resting flat on the table.',
      verification: 'community-recollection',
    },
    {
      title: 'Recycling Discards Without Dead Cards',
      text: 'Discarded cards are never permanently out of reach: when the central Stock Pile empties during long passing battles, shuffling the Discard Pile returns every previously tossed rank or suit back into play.',
      verification: 'documented-version',
    },
  ],
  relatedGames: ['go-fish', 'sevens', 'porridge', 'red-or-black'],
  interactiveExperiences: {
    playPath: '/games/donkey/play',
    playLabel: 'Play Donkey',
    rulesAnchorId: 'how-to-play',
    rulesLabel: 'Read Full Rules',
  },
  lastUpdated: '2026-12-08',
  seo: {
    title: 'Donkey Card Game Rules & Interactive Play – Our Childhood Archive',
    description:
      'Learn how to play Donkey with 2–4 players, Four of a Kind or Same Suit sets, 2-player exchange cycles, Sneak Freeze reactions, and D-O-N-K-E-Y scoring.',
  },
};
