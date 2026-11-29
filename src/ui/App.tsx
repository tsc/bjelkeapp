import { MaterialsPage } from './pages/MaterialsPage';

export function App() {
  return (
    <>
      <header className="top">
        <h1>Bjelkeapp</h1>
        <p>Trebjelker etter NS-EN 1995-1-1 + NA · fase 0</p>
      </header>
      <main>
        <MaterialsPage />
      </main>
    </>
  );
}
