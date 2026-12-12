// Corpus factory configuration. All difficulty dials live here.
// The generator is seeded: same config, same corpus, byte for byte.

export interface CorpusConfig {
  seed: number;
  // Rough hero-pack target in estimated tokens (4 chars per token).
  targetTokens: number;
  charsPerToken: number;
  // Page counts per hero document. Turning these up is the size dial;
  // filler is realistic claim correspondence generated from templates,
  // never lorem ipsum.
  heroPages: {
    policy: number;
    emails: number;
    inspection: number;
    invoices: number;
    callNotes: number;
  };
  fleetPages: {
    policy: number;
    emails: number;
    inspection: number;
    invoices: number;
    callNotes: number;
  };
}

export const CONFIG: CorpusConfig = {
  seed: 20261212,
  targetTokens: 320000,
  charsPerToken: 4,
  heroPages: {
    policy: 130,
    emails: 230,
    inspection: 40,
    invoices: 20,
    callNotes: 40,
  },
  fleetPages: {
    policy: 26,
    emails: 44,
    inspection: 10,
    invoices: 6,
    callNotes: 10,
  },
};
