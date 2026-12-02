import type { Game } from '../../types/game';

export const sevenAndHalfGame: Game = {
  id: 'game-seven-and-a-half',
  slug: 'seven-and-a-half',
  accessionCode: 'OC-006',
  name: '7½ (Seven and a Half)',
  alternativeNames: ['Seven and a Half', 'Sette e Mezzo'],
  category: 'Card Games',
  secondaryCategories: ['Indoor Games', 'Group Games'],
  shortSummary:
    'A traditional 40-card banking game where players compete against the dealer to reach as close to 7½ points as possible without busting—or hit exact 7½ to take over the bank.',
  description:
    'A classic card game played with a 40-card deck (8s, 9s, and 10s removed) in which players receive one face-down card, decide whether to Hit or Stand against a dealer, manage stakes or casual points, and claim the dealer role by achieving exactly 7½.',
  coverImage: {
    src: '/src/assets/images/seven_and_half_cards_1796239234196.jpg',
    alt: 'A 7 of Hearts and a King of Diamonds forming 7½ beside a face-down 40-card deck and vintage clay chips on a sunlit wooden table',
    caption:
      'Illustrative photograph: A Seven of Hearts and King of Diamonds (7 + ½ = 7½) alongside a 40-card deck and chips. Not an archival family photograph.',
    isIllustrative: true,
  },
  status: 'published',
  featured: true,
  playerCount: '2–6 players (1 dealer + 1–5 players)',
  equipment: [
    'One 40-card deck (standard 52-card deck with all 8s, 9s, and 10s removed)',
    'Chips, counters, or paper scorekeeping (optional)',
    'A flat playing surface',
  ],
  difficulty: 'Moderate',
  duration: '15–30 minutes per session',
  spaceRequired: 'Flat tabletop or stoep table',
  objective:
    'Achieve a card total as close as possible to 7½ points without exceeding 7½, defeat the dealer’s final hand, and optionally take over the bank by reaching exactly 7½.',
  setup: [
    {
      type: 'paragraph',
      text: 'Start with a standard 52-card deck without Jokers and remove all four 8s, four 9s, and four 10s, leaving a 40-card deck.',
    },
    {
      type: 'table',
      caption: '40-card deck composition and point values in 7½',
      headers: ['Card', 'Quantity', 'Point Value'],
      rows: [
        ['Ace (A)', '4', '1 point'],
        ['2 through 7', '24 (4 each)', 'Face value (2–7 points)'],
        ['Jack (J), Queen (Q), King (K)', '12 (4 each)', '½ point (0.5)'],
      ],
    },
    {
      type: 'ordered-list',
      items: [
        {
          title: 'Choose the first dealer (banker)',
          text: 'Select one player randomly or by agreement to start as the dealer. All other players play against the dealer.',
        },
        {
          title: 'Place stakes before dealing (chips mode)',
          text: 'Before cards are dealt, each non-dealer player places a stake within the table minimum and maximum (or play casually without chips).',
        },
        {
          title: 'Shuffle, optional cut, and deal counter-clockwise',
          text: 'Shuffle all 40 cards thoroughly. Another player may cut the deck. The dealer deals one card face down to each player counter-clockwise, receiving the last card themselves.',
        },
      ],
    },
  ],
  sections: [
    {
      id: 'card-values-and-deck',
      title: 'Cards, Point Values & Hand Totals',
      verification: 'documented-version',
      blocks: [
        {
          type: 'paragraph',
          text: 'Every hand’s total is the sum of its card values: Aces count as 1, numbered cards 2–7 count at face value, and Jacks, Queens, and Kings each count as ½ point.',
        },
        {
          type: 'card-example',
          title: 'Example Exact 7½ Hand (7 + ½)',
          description:
            'Combining a 7 with any court card (Jack, Queen, or King) produces exactly 7½ points—the strongest standard hand in the game.',
          cards: [
            { rank: '7', suit: 'hearts', label: '7♥ (7)', highlight: true },
            { rank: 'K', suit: 'diamonds', label: 'K♦ (½)', highlight: true },
          ],
          caption: 'Fig. 1 — 7♥ + K♦ equals 7 + ½ = 7½ points without going bust.',
        },
        {
          type: 'callout',
          variant: 'warning',
          title: 'Going Bust (Over 7½)',
          text: 'Any hand whose total exceeds 7½ (such as 8 or higher) busts immediately. A busted player loses automatically, reveals their cards, and forfeits their stake to the dealer straight away.',
        },
      ],
    },
    {
      id: 'how-to-play',
      title: 'How a Round Is Played',
      verification: 'documented-version',
      blocks: [
        {
          type: 'ordered-list',
          items: [
            {
              title: 'Inspect your face-down initial card',
              text: 'Each player privately looks at their single face-down card without showing opponents or the dealer.',
            },
            {
              title: 'Player turns (counter-clockwise from the dealer)',
              text: 'Beginning with the player to the dealer’s right and moving counter-clockwise, each non-dealer chooses to Hit (receive another card face up) or Stand (keep their current total). Players may keep hitting until they Stand, reach 7½, or Bust.',
            },
            {
              title: 'Dealer’s turn (last)',
              text: 'After every non-dealer finishes, the dealer turns their initial face-down card face up and chooses to Hit (face up) or Stand against all remaining non-bust players.',
            },
            {
              title: 'Settle hands independently',
              text: 'Each surviving player is compared separately against the dealer. If the dealer busts, every non-bust player wins even money.',
            },
          ],
        },
      ],
    },
    {
      id: 'ties-and-dealer-takeover',
      title: 'Ties, Payouts & Taking Over as Dealer',
      verification: 'documented-version',
      blocks: [
        {
          type: 'table',
          caption: 'Standard outcome and dealer-rotation rules in 7½',
          headers: ['Situation', 'Standard Rule Outcome'],
          rows: [
            ['Player total > Dealer total (both ≤ 7½)', 'Player wins 1:1 (even money)'],
            ['Dealer total > Player total (both ≤ 7½)', 'Dealer wins player’s stake'],
            ['Equal non-bust totals (Tie)', 'Dealer wins ties by default (configurable to Push)'],
            ['Player busts (> 7½)', 'Player loses immediately and forfeits stake before dealer plays'],
            ['Dealer busts (> 7½)', 'All non-bust players win their stakes'],
            ['Player hits exact 7½', 'Eligible to become the next round’s dealer (first in dealing order if multiple)'],
            ['Both player and dealer hit 7½', 'Current dealer keeps the bank'],
          ],
        },
      ],
    },
    {
      id: 'example-round',
      title: 'Worked Three-Player Round Example',
      verification: 'documented-version',
      blocks: [
        {
          type: 'paragraph',
          text: 'Suppose Player 3 is the dealer with a 500-chip bankroll, while Player 1 bets 10 chips and Player 2 bets 20 chips:',
        },
        {
          type: 'table',
          caption: 'Sample round showing counter-clockwise play, bust forfeiture, and dealer settlement',
          headers: ['Seat', 'Cards Drawn', 'Final Total', 'Outcome'],
          rows: [
            ['Player 1', '4♠ (hidden) + 3♣ + Q♥', '7½', 'Stands at 7½; beats dealer 6½ (+10 chips) and takes over as next dealer'],
            ['Player 2', '6♦ (hidden) + 5♣', '11 (Bust)', 'Busts immediately; 20-chip stake transfers to dealer before dealer plays'],
            ['Player 3 (Dealer)', '5♥ (revealed) + A♠ + J♣', '6½', 'Loses 10 chips to Player 1, keeps 20 chips from Player 2 (+10 net)'],
          ],
        },
      ],
    },
  ],
  variations: [
    {
      id: 'ties-push-var',
      name: 'Ties Push (Stake Returned)',
      summary: 'Equal non-bust totals between a player and the dealer return the player’s stake instead of awarding it to the dealer.',
      verification: 'documented-version',
      details: [
        'Selectable in setup rules as an alternative to the traditional "Dealer Wins Ties" rule.',
      ],
    },
    {
      id: 'natural-seven-half-var',
      name: 'Natural 7½ (7 + Court Card)',
      summary: 'A two-card 7½ beats multi-card 7½ hands, pays double (2:1), and automatically claims the bank.',
      verification: 'documented-version',
      details: [
        'Disabled by default to preserve standard 1:1 payouts; toggleable in house rules.',
      ],
    },
    {
      id: 'wild-card-var',
      name: 'Wild Card (Matta — K♦, 7♥, or A♠)',
      summary: 'Designates one special card as wild so it automatically assumes the strongest valid value (½ or 1–7) without busting.',
      verification: 'documented-version',
      details: [
        'Traditional Italian/community rule variant; choose K♦, 7♥, or A♠ in setup options.',
      ],
    },
    {
      id: 'pair-of-sevens-var',
      name: 'Pair of Sevens Special Hand',
      summary: 'Holding two 7s stands as a special 7½ hand instead of busting at 14.',
      verification: 'documented-version',
      details: [
        'Disabled by default; toggleable in setup options.',
      ],
    },
  ],
  culturalNotes: [
    {
      title: 'Shared Card Table Tradition',
      text: 'Played across families and social gatherings under names like Seven and a Half and Sette e Mezzo, 7½ bridges simple arithmetic with bluffing around a single hidden card.',
      verification: 'documented-version',
    },
    {
      title: 'Respecting House Variations',
      text: 'Whether your household lets ties push, treats the King of Diamonds as wild, or plays strictly for bragging rights without chips, the interactive table exposes each variation cleanly in setup.',
      verification: 'community-recollection',
    },
  ],
  relatedGames: ['red-or-black', 'porridge', 'sevens', 'go-fish'],
  interactiveExperiences: {
    playPath: '/games/seven-and-a-half/play',
    playLabel: 'Play 7½',
    rulesAnchorId: 'card-values-and-deck',
    rulesLabel: 'Read Full Rules',
  },
  lastUpdated: '2026-12-02',
  seo: {
    title: '7½ (Seven and a Half) Card Game Rules & Interactive Play – Our Childhood Archive',
    description:
      'Learn how to play 7½ (Seven and a Half) with a 40-card deck, card values, hitting and standing, dealer turns, virtual chips, banker takeover, and optional house variations.',
  },
};
