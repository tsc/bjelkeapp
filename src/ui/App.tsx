import { useState } from 'react';
import { BeamPage } from './pages/BeamPage';
import { MaterialsPage } from './pages/MaterialsPage';

type Tab = 'beam' | 'materials';

export function App() {
  const [tab, setTab] = useState<Tab>('beam');
  return (
    <>
      <header className="top">
        <div>
          <h1>Bjelkeapp</h1>
          <p>Trebjelker etter NS-EN 1995-1-1 + NA</p>
        </div>
        <nav className="tabs">
          <button className={tab === 'beam' ? 'active' : ''} onClick={() => setTab('beam')}>
            Bjelke
          </button>
          <button
            className={tab === 'materials' ? 'active' : ''}
            onClick={() => setTab('materials')}
          >
            Materialer
          </button>
        </nav>
      </header>
      <main>{tab === 'beam' ? <BeamPage /> : <MaterialsPage />}</main>
    </>
  );
}
