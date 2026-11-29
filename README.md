# Bjelkeapp

Kapasitet og utnyttelse av trebjelker (heltre, limtre, LVL) etter NS-EN 1995-1-1 + NA, med lastkombinasjoner, nedbøyning, egenfrekvens, reaksjoner og eksport til PDF og FEM-Design (struxml).

Se [PLAN.md](PLAN.md) for plan og faser.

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
