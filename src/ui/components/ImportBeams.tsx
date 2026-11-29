import { useRef, useState } from 'react';
import type { Beam } from '../../core/model';
import {
  BEAM_COLUMNS,
  importBeams,
  parseCsv,
  POINT_COLUMNS,
  TEMPLATE_BEAMS,
  TEMPLATE_POINTS,
  type ImportResult,
  type Row,
} from '../../core/importBeams';

const HELP: Row[] = [
  ['Kolonne', 'Forklaring'],
  ['Navn', 'Påkrevd. Unikt navn på bjelken, f.eks. E1-B01.'],
  ['Material', 'F.eks. GL30c, GL24h, C24. Tom = GL30c.'],
  [
    'b (mm), h (mm)',
    'Påkrevd. Bredde og høyde. Sammensatt limtre (f.eks. 280 = 2×140) gjenkjennes.',
  ],
  ['L1 (m), L2 (m)', 'Påkrevd L1. Fyll inn L2 for kontinuerlig bjelke over 2 spenn.'],
  ['Opplegg (mm)', 'Opplegglengde for alle opplegg. Tom = 100.'],
  ['Klimaklasse', '1, 2 eller 3. Tom = prosjektets.'],
  ['Lastangrep', 'overkant, tyngdepunkt eller underkant. Tom = overkant.'],
  ['Avstivet', 'ja = trykkranden er avstivet (ingen kipping). Tom = nei.'],
  ['Egenvekt', 'ja/nei. Tom = ja.'],
  ['Svingning', 'ja/nei: kontroller svingninger. Tom = ja.'],
  ['Lastbredde (m)', 'Påkrevd når det er flatelaster (kN/m²).'],
  [
    '<kategori> (kN/m)',
    'Linjelast over hele bjelken. Kategori: G, Q_A, Q_B, Q_C, Q_D, Q_E, Q_H, S, W.',
  ],
  [
    '<kategori> (kN/m²)',
    'Flatelast × lastbredde. Legg til flere kolonner ved behov, f.eks. «Q_A (kN/m²)».',
  ],
  ['Arket Punktlaster', 'Bjelke, Kategori, P (kN), x (m) fra venstre opplegg, Navn (valgfritt).'],
];

/** Last ned mal (Excel) med eksempelrader og forklaring. */
async function downloadTemplate() {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  await writeXlsxFile([
    { sheet: 'Bjelker', data: [[...BEAM_COLUMNS], ...TEMPLATE_BEAMS] as never },
    { sheet: 'Punktlaster', data: [[...POINT_COLUMNS], ...TEMPLATE_POINTS] as never },
    { sheet: 'Forklaring', data: HELP as never },
  ]).toFile('bjelkeapp-mal.xlsx');
}

async function readFile(file: File, taken: string[]): Promise<ImportResult> {
  if (/\.csv$|\.txt$/i.test(file.name)) return importBeams(parseCsv(await file.text()), [], taken);
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  const sheets = await readXlsxFile(file);
  const find = (name: string) => sheets.find((s) => s.sheet.trim().toLowerCase() === name);
  const beams = find('bjelker') ?? sheets[0];
  const points = find('punktlaster');
  return importBeams((beams?.data ?? []) as Row[], (points?.data ?? []) as Row[], taken);
}

/** Importer bjelker fra Excel eller CSV, med forhåndsvisning før de legges til. */
export function ImportBeams({ taken, onAdd }: { taken: string[]; onAdd: (beams: Beam[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportResult & { file: string }>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  return (
    <div className="import">
      <div className="row">
        <button type="button" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? 'Leser …' : 'Importer fra Excel/CSV …'}
        </button>
        <button
          type="button"
          className="link"
          onClick={() => downloadTemplate().catch((e) => setError(String(e)))}
        >
          Last ned mal (Excel)
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setBusy(true);
            setError(undefined);
            try {
              setResult({ ...(await readFile(f, taken)), file: f.name });
            } catch (err) {
              setResult(undefined);
              setError(
                /xls_file|XLS_FILE/i.test(String(err))
                  ? 'Gamle .xls-filer støttes ikke. Lagre som .xlsx eller CSV.'
                  : `Kunne ikke lese filen: ${err instanceof Error ? err.message : String(err)}`,
              );
            } finally {
              setBusy(false);
            }
          }}
        />
      </div>
      {error && <p className="warn">⚠ {error}</p>}
      {result && (
        <div className="import-preview">
          <strong>
            {result.file}: {result.beams.length} bjelke{result.beams.length === 1 ? '' : 'r'} klare
            {result.errors.length ? `, ${result.errors.length} feil` : ''}
          </strong>
          {result.beams.length > 0 && (
            <p className="small">{result.beams.map((b) => b.name).join(', ')}</p>
          )}
          {result.errors.length > 0 && (
            <ul className="u-bad small">
              {result.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {result.warnings.length > 0 && (
            <ul className="muted small">
              {result.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={result.beams.length === 0}
              onClick={() => {
                onAdd(result.beams);
                setResult(undefined);
              }}
            >
              Legg til {result.beams.length} bjelke{result.beams.length === 1 ? '' : 'r'}
            </button>
            <button type="button" className="link" onClick={() => setResult(undefined)}>
              Avbryt
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
