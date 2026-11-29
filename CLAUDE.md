# Bjelkeapp

Webapp for kapasitet og utnyttelse av trebjelker etter NS-EN 1995-1-1 med norsk NA.

- Følg **PLAN.md**. Bygg én fase om gangen, og ikke gå videre før testene er grønne.
- Beregningskjernen (`src/core`) er ren TypeScript uten React-avhengigheter.
- Alle tallverdier fra standarder ligger i `src/data/*.json`, aldri hardkodet. Usikre verdier merkes `// TODO verifiser`.
- Interne enheter: N, mm, MPa, kg. Konvertering kun i UI.
- Hver kontroll returnerer CalcSteps (formel, innsatte tall, resultat, §-henvisning).
- Skriv på norsk i UI og rapport.
- Whiteboard med oversikt: https://claude.ai/artifact/VHmn3H7bnfrjECnJqjxmPY
