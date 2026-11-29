// Fase 4: knutepunkt (NS-EN 1995-1-1 kap. 8). Kun interface nå.

/** Reaksjon i et opplegg, i N. */
export type SupportReaction = {
  beamId: string;
  supportIndex: number;
  combinationId: string;
  Fz: number;
};

export interface ConnectionCheck {
  input: SupportReaction[];
}
