/** Prices in dollars per million tokens: input, output, cache read. */
export const MODELS: { id: string; name: string; blurb: string; price: [number, number, number]; fallback: boolean }[] = [
  { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', blurb: 'The best storyteller of the three', price: [4, 20, 0.2], fallback: true },
  { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', blurb: 'Half the price of Opus', price: [2, 10, 0.1], fallback: true },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', blurb: 'Pennies per adventure, plainer prose', price: [0.1, 0.5, 0.01], fallback: false },
];
