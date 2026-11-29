# Bjelkeapp

Kapasitet og utnyttelse av trebjelker (heltre, limtre, LVL) etter NS-EN 1995-1-1 + NA, med lastkombinasjoner, nedbøyning, egenfrekvens, reaksjoner og eksport til PDF og FEM-Design (struxml).

Se [PLAN.md](PLAN.md) for plan og faser.

## Status

- **Fase 0** ✅ Oppsett, datafiler med zod-validering, materialoppslag.
- **Fase 1** ✅ Enkeltbjelke (ett spenn og 2 spenn), Timoshenko-FE-løser, lastkombinasjoner
  (6.10a/b, SLS), kontroller for bøyning, skjær, trykk ⊥ fiber, kipping, nedbøyning og
  svingninger, reaksjoner og bjelkedetalj med alle CalcSteps. Verifikasjonseksempler i
  `tests/verification`.

- **Fase 2A** ✅ Prosjekt med mange bjelker: prosjekttabell (sortering, filter, farger),
  massehandlinger, lagring og åpning av JSON, prosjektinnstillinger og ψ-faktorer.

- **Fase 2B** ✅ Import av bjelker fra Excel (.xlsx) og CSV med mal, og rapport (PDF via
  nettleserens utskrift) med sammendrag og alle beregningssteg.

Alle tallverdier fra standarder er merket «TODO verifiser» til de er kontrollert.

## Kom i gang

```bash
npm install
npm run dev        # utviklingsserver
npm test           # Vitest
npm run lint       # ESLint
npm run build      # typesjekk + produksjonsbygg
```

Appen publiseres til GitHub Pages fra `main` via `.github/workflows/pages.yml`
(https://tsc.github.io/bjelkeapp/). Krever at Pages er satt til «GitHub Actions» under
Settings → Pages.
