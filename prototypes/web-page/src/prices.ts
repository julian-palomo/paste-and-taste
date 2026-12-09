// The two models #62 compared, with their published prices in USD per
// million tokens and how this spike estimates tokens from characters. No
// call is made: these only price the pages a model would take. Update a
// figure only from its source, and change `read` with it.

export type Estimate = {
  model: string;
  inputPerM: number;
  outputPerM: number;
  /** A price the source announces from a later date, if any. */
  later: { from: string; inputPerM: number; outputPerM: number } | null;
  charsPerToken: number;
  /** Where the characters-per-token figure comes from, and how firm it is. */
  tokenRule: string;
  source: string;
  read: string;
};

export const GEMINI: Estimate = {
  model: "gemini-3.8-flash",
  // Paid tier. Output includes thinking tokens.
  inputPerM: 0.75,
  outputPerM: 3.75,
  later: { from: "2027-01-01", inputPerM: 1.5, outputPerM: 7.5 },
  charsPerToken: 4,
  tokenRule:
    '"a token is equivalent to about 4 characters" (https://aistudio.google.com/docs/tokens, read 2026-12-09)',
  source: "https://aistudio.google.com/docs/pricing",
  read: "2026-12-09",
};

export const CLAUDE: Estimate = {
  model: "claude-haiku-5-5",
  // For prompts up to 100,000 input tokens.
  inputPerM: 0.1,
  outputPerM: 0.5,
  later: null,
  // Anthropic publishes no characters-per-token rule, and its token counting
  // needs a key, which the owner hasn't allowed yet. Its pricing page's only
  // figure is an example: "Average webpage (10 kB): ~2,500 tokens".
  charsPerToken: 4,
  tokenRule:
    'no published rule; the pricing page\'s example "Average webpage (10 kB): ~2,500 tokens", taken as 4 characters a token (https://platform.claude.com/docs/en/about-claude/pricing, read 2026-12-09)',
  source: "https://platform.claude.com/docs/en/about-claude/pricing",
  read: "2026-12-09",
};

/** Output tokens assumed for one recipe as structured output, for the estimate only. */
const ASSUMED_OUTPUT_TOKENS = 1000;

export function tokensFor(estimate: Estimate, characters: number): number {
  return Math.ceil(characters / estimate.charsPerToken);
}

export function costUsd(estimate: Estimate, inputTokens: number, later = false): number {
  const price = later && estimate.later ? estimate.later : estimate;
  return (inputTokens * price.inputPerM + ASSUMED_OUTPUT_TOKENS * price.outputPerM) / 1e6;
}
