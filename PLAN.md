# Bjelkeapp – NS-EN 1995-1-1 + NA

Webapp for kapasitet og utnyttelse av trebjelker (heltre, limtre, LVL) etter NS-EN 1995-1-1 med norsk nasjonalt tillegg. Viser alle beregninger og mellomregninger, håndterer mange bjelker samtidig og eksporterer til PDF og FEM-Design (struxml).

> **Til Claude Code:** Les hele filen før du starter. Bygg fase for fase. Ikke gå videre før testene for fasen er grønne. Alle tallverdier fra standarden ligger i datafiler (ikke i koden) og skal verifiseres mot NS-EN 1995-1-1, NS-EN 1990, EN 338, EN 14080 og NA før de tas i bruk. Marker usikre verdier med `// TODO verifiser`.

---

## 1. Beslutninger

| Tema                    | Valg                                                                                                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plattform               | Webapp: Vite + React + TypeScript. Kjernen er ren TS uten UI-avhengigheter, så den kan gjenbrukes i en annen frontend senere (desktop, Node-CLI, eller portes til Python). |
| Standard                | NS-EN 1995-1-1 + NA som standard. Alle NA-verdier kan overstyres per prosjekt og per bjelke. Overstyrte verdier markeres i UI og rapport.                                  |
| Statiske systemer (MVP) | Fritt opplagt ett spenn, og kontinuerlig bjelke over 2 spenn (ulike spennlengder tillatt).                                                                                 |
| Resultater              | Utnyttelser, nedbøyning, egenfrekvens og **reaksjoner per opplegg, per lasttilfelle og per kombinasjon**.                                                                  |
| Fremtid                 | Datamodellen er klar for knutepunktdesign (kap. 8) og FEM-Design-eksport.                                                                                                  |
| Enheter internt         | N, mm, MPa (N/mm²), kg. Konvertering kun i UI (kN, kN/m, kN/m², m).                                                                                                        |

## 2. Mappestruktur

```
/src
  /core                 # ren TS, ingen React
    /units              # konvertering, formattering
    /materials          # oppslag i materialdata, typer
    /sections           # tverrsnittsegenskaper (A, Iy, Iz, Wy, Itor)
    /loads              # lasttilfeller, lastkombinasjoner, kmod-valg
    /analysis           # 1D-bjelkesolver (statikk, reaksjoner, egenfrekvens)
    /checks             # én fil per kontroll (bending.ts, shear.ts, ...)
    /report             # bygger "calc steps" (formel, innsatt, resultat, §)
    /export             # struxml, json
    /connections        # (fase 4) knutepunkt – tom modul med interface nå
  /data
    materials.json      # C14–C50, GL20h–GL32h, GL20c–GL32c, (LVL)
    dimensions.json     # standard limtre- og heltredimensjoner
    na-norway.json      # γM, kmod, kdef, ψ, γG/γQ, kcr, kc90, nedbøyningsgrenser
  /ui
    /components
    /pages              # ProjectTable, BeamDetail, Settings
/tests
  /core                 # enhetstester per kontroll
  /verification         # håndberegnede eksempler (fasit)
```

## 3. Datamodell (TypeScript)

```ts
type Project = {
  id: string;
  name: string;
  settings: ProjectSettings; // klimaklasse, konsekvensklasse, NA-overstyringer
  beams: Beam[];
  links: BeamLink[]; // bjelke-på-bjelke (frekvens, reaksjon som last)
};

type Beam = {
  id: string;
  name: string; // f.eks. "E1-B01"
  material: MaterialRef; // "GL30c" | "C24" | egendefinert
  section: { b: number; h: number }; // mm
  system: SimpleSpan | TwoSpanContinuous;
  supports: Support[]; // posisjon, opplegglengde, (senere: knutepunkt-ref)
  loads: LoadCase[];
  serviceClass?: 1 | 2 | 3; // overstyrer prosjekt
  overrides?: Partial<NAValues>; // overstyrte NA-verdier
  lateralRestraint: { lef?: number; loadPosition: 'top' | 'centroid' | 'bottom' };
  deflectionLimits?: { inst?: number; fin?: number; netFin?: number }; // L/x
};

type SimpleSpan = { kind: 'simple'; L: number };
type TwoSpanContinuous = { kind: 'twoSpan'; L1: number; L2: number };

type LoadCase = {
  id: string;
  category: 'G' | 'Q_A' | 'Q_B' | 'Q_C' | 'Q_D' | 'Q_E' | 'Q_H' | 'S' | 'W';
  duration: 'P' | 'L' | 'M' | 'S' | 'I'; // standard fra kategori, kan overstyres
  loads: (LineLoad | PointLoad | AreaLoad)[];
};
type LineLoad = { kind: 'line'; q: number; x1?: number; x2?: number; span?: 1 | 2 }; // N/mm
type PointLoad = { kind: 'point'; P: number; x: number }; // N, mm
type AreaLoad = { kind: 'area'; p: number; tributaryWidth: number }; // N/mm², mm

type BeamLink = {
  carried: string;
  carrier: string; // sekundærbjelke -> bærebjelke
  supportIndex: number;
  x: number; // hvilken reaksjon, hvor på bærebjelken
  useForFrequency: boolean; // Dunkerley
  useAsLoad: boolean; // reaksjon blir punktlast
};

type CalcStep = {
  id: string;
  title: string;
  clause: string; // "NS-EN 1995-1-1 6.1.6 (6.11)"
  formula: string; // LaTeX / KaTeX
  substituted: string; // med innsatte tall
  value: number;
  unit: string;
  utilization?: number; // for kontroller
  overridden?: boolean;
};
```

Alle kontroller returnerer `{ utilization, governingCombo, steps: CalcStep[] }`. UI og PDF viser bare `steps`, så rapport og app er alltid like.

## 4. Materialdata

**materials.json:** for hver klasse lagres `fm_k, ft0_k, ft90_k, fc0_k, fc90_k, fv_k, E0_mean, E0_05, E90_mean, G_mean, G_05, rho_k, rho_mean` og `type: 'solid' | 'glulam' | 'lvl'`.

- Heltre C14–C50 (EN 338:2016)
- Limtre GL20h–GL32h og GL20c–GL32c (EN 14080:2013)
- LVL (f.eks. Kerto S/Q) som valgfritt, egendefinert sett

**dimensions.json:**

- Limtre: bredder 42, 66, 90, 115, 140, 165, 190, 215 mm og høyder i lamelltrinn på 45 mm (90–1350). Sjekk mot leverandørens lagerliste (f.eks. Moelven).
- Heltre: 36×98, 48×98, 48×148, 48×198, 48×223, 73×198, 98×198 osv.
- Hurtigvelger i UI: søk «GL30c 140×405» eller velg bredde, så høyde.

**na-norway.json** (alle verdier merkes `// TODO verifiser mot NA`):

- γM: heltre, limtre og LVL
- kmod: tabell 3.1 (klimaklasse × lastvarighet)
- kdef: tabell 3.2
- kh: heltre `min((150/h)^0.2, 1.3)` for h < 150; limtre `min((600/h)^0.1, 1.1)` for h < 600
- kcr = 0.67
- kc,90: 1.25 heltre og 1.5 limtre ved gitte vilkår, ellers 1.0
- Lastvarighet per kategori (sjekk hvordan NA klassifiserer snø)
- ψ0, ψ1, ψ2 per kategori (NS-EN 1990 NA tabell NA.A1.1)
- γG og γQ for 6.10a og 6.10b, ξ, KFI per konsekvensklasse
- Standard nedbøyningsgrenser, overstyrbare

## 5. Lastkombinasjoner (NS-EN 1990 + NA)

- Generer automatisk alle kombinasjoner med hver variabel last som dominerende:
  - Bruddgrense: 6.10a og 6.10b
  - Bruksgrense: karakteristisk, ofte forekommende og tilnærmet permanent
- Egenvekt av bjelken legges til automatisk som eget G-tilfelle (ρmean · A · g). Kan slås av.
- **kmod per kombinasjon** = kmod for lasten med kortest varighet i kombinasjonen (3.1.3 (2)). Vis det i CalcStep.
- 2 spenn: G alltid på begge spenn. Variable laster mønstres (spenn 1, spenn 2, begge) for maks felt-, støtte- og opplagerkrefter. Maks og min reaksjon lagres.
- Hver kombinasjon får en lesbar ID, f.eks. `ULS-6.10b: 1.2G + 1.5S + 1.05Q_A`.

## 6. Analyse (1D-bjelkesolver)

Bruk en liten **Timoshenko-bjelke-FE-solver** i stedet for tabellformler:

- Håndterer 1 og 2 spenn, punktlaster, delvise linjelaster og opplegg med fjær senere.
- Gir V(x), M(x), w(x) og reaksjoner per lasttilfelle. Kombinasjoner lages ved superposisjon (lineært).
- Skjærdeformasjon er med (relevant for limtre med høy h/L).
- Egenfrekvens: generalisert egenverdiproblem `K φ = ω² M φ` med konsistent massematrise. Gir f1 også for ulike spenn.
- Masse for frekvens: G + ψ2·Q (kan overstyres), i kg/m.
- Rapporten viser i tillegg den analytiske verdien for fritt opplagt bjelke, `f1 = π/(2L²)·√(EI/m)`, som kontroll.
- Finn ekstremalverdier ved å diskretisere tett (≥ 20 elementer per spenn) og ved lastpunkter og opplegg.

**Testes mot lukkede løsninger:** qL²/8, 5qL⁴/(384EI), 2-spenn like spenn (støttemoment −qL²/8, midtreaksjon 1.25qL) og PL/4.

## 7. Kontroller (én fil hver i /core/checks)

| Kontroll                  | Punkt               | Merknad                                                                                                            |
| ------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Bøyning                   | 6.1.6 (6.11)        | kh, kmod, γM                                                                                                       |
| Skjær                     | 6.1.7 (6.13)        | b_ef = kcr·b. Valg om å redusere V nær opplegg (6.1.7 (3))                                                         |
| Trykk ⊥ fiber ved opplegg | 6.1.5 (6.3)         | Aef med +30 mm (eller mindre), kc,90. Foreslår minste opplegglengde                                                |
| Kipping                   | 6.3.3 (6.33)        | σm,crit etter (6.31) generell form med E0,05, G0,05 og Itor. ℓef fra tabell 6.1 + lastangrepspunkt. λrel,m → kcrit |
| Bøyning + aksial          | 6.2.3 / 6.2.4       | Klargjøres i datamodellen, aktiveres senere                                                                        |
| Nedbøyning                | 2.2.3, 2.3.2.2, 7.2 | w_inst, w_creep, w_fin = w_inst,G(1+kdef) + w_inst,Q(1+ψ2·kdef). Grenser L/x                                       |
| Svingninger               | 7.3 + NA            | f1 > 8 Hz og nedbøyning for 1 kN punktlast. Valg av NA-kriterium                                                   |
| Dunkerley                 | –                   | 1/f² = 1/f_bjelke² + 1/f_bærer², via BeamLink                                                                      |

Hver kontroll: utnyttelse η = Ed/Rd. Styrende kombinasjon og hele utregningen lagres i CalcStep.

## 8. UI

- **Prosjektoversikt:** tabell med én rad per bjelke. Kolonner: navn, material, b×h, L, system, η-bøy, η-skjær, η-⊥, η-kipp, w/grense, f1 og maks reaksjoner. Farger: grønn < 0.8, gul 0.8–1.0, rød > 1.0. Sortering og filter.
- **Bjelkedetalj:** inndata til venstre, resultater til høyre. Diagrammer for M, V og w per kombinasjon. Beregning med formler (KaTeX) som kan foldes ut per kontroll.
- **Hurtigvelger:** material og dimensjon. Knapp for «finn minste høyde som går».
- **Massehandlinger:** dupliser bjelke, og endre material, klimaklasse eller last for flere bjelker samtidig.
- **Reaksjonstabell:** per opplegg, per lasttilfelle (karakteristisk) og per kombinasjon. Kan kopieres eller eksporteres til CSV for knutepunkt og underliggende konstruksjon.
- **Innstillinger:** NA-verdier vises med standardverdi. Overstyring krever at du skriver en begrunnelse, som vises i rapporten.

## 9. Faser og akseptkriterier

### Fase 0 – Oppsett

- Vite + React + TS, Vitest, ESLint/Prettier
- Datafiler med typer og valideringsskjema (zod)
- ✅ `npm test` kjører, og materialoppslag er testet

### Fase 1 – MVP enkeltbjelke

- Fritt opplagt og 2-spenn kontinuerlig, med linje-, punkt- og flatelast
- Lastkombinasjoner, alle kontroller i tabellen over, nedbøyning, egenfrekvens og reaksjoner
- Bjelkedetalj med alle CalcSteps
- ✅ Minst 3 verifikasjonseksempler (heltre C24, limtre GL30c, 2-spenn) som stemmer med håndberegning innenfor 0.5 %

### Fase 2 – Mange bjelker

- Prosjekttabell, lagring og åpning av JSON, CSV/Excel-import (SheetJS), PDF-rapport
- ✅ Import av 20 bjelker fra Excel, og en PDF som viser samme tall som appen

### Fase 3 – Utvidelser

- NA-overstyring med begrunnelse
- BeamLink: Dunkerley og reaksjon som last på bærebjelke (rekkefølge etter avhengighet, sykler oppdages)
- Optimalisering av tverrsnitt, brann (redusert tverrsnitt, NS-EN 1995-1-2), hakk (6.5.2), hull, saltak- og krumme bjelker (6.4)

### Fase 4 – Eksport og knutepunkt

- **FEM-Design struxml:** bjelker som `bar`, med material, tverrsnitt, opplegg, lasttilfeller, laster og lastkombinasjoner. Bruk XSD fra FEM-Design-installasjonen og StruSoft sitt åpne FEM-Design API (GitHub: strusoft/femdesign-api) som referanse for strukturen. Test ved å åpne filen i FEM-Design.
- **Knutepunkt:** modul `/core/connections` med interface `ConnectionCheck { input: SupportReaction[]; ... }`. Første kandidater: bjelkesko, dybler og skruer etter kap. 8, og oppleggstrykk mot stål eller betong.
- ✅ Struxml åpnes i FEM-Design med riktig geometri og laster

## 10. Verifikasjon

- Hver kontroll har enhetstester med kjente tall.
- `/tests/verification` inneholder fullstendige eksempler som er håndregnet, eller hentet fra Limtreboka og Treteknisk.
- Snapshot-test av CalcSteps, slik at endringer i rapporten blir synlige.
- Rapporten viser versjon av appen og datafilene.

## 11. Senere ideer

- Snølast per kommune (sk etter NA) og vindlast-hjelper
- CLT og LVL som egne materialtyper
- Sammenligning av to prosjektrevisjoner
- Valg av standardversjon (dagens NS-EN 1995 og 2. generasjon EN 1995 når den kommer med NA)
- Desktop-app (Tauri) eller Python-port av kjernen
