import { useState } from 'react';
import { BeamPage } from './pages/BeamPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { ProjectPage } from './pages/ProjectPage';
import { ReportPage } from './pages/ReportPage';
import { useProjects } from './useProject';
import { useProjectAnalysis } from './projectAnalysis';

type Tab = 'project' | 'beam' | 'materials' | 'report';

export function App() {
  const api = useProjects();
  const { project, updateBeam, setProject } = api;
  const analysis = useProjectAnalysis(project);
  const [tab, setTab] = useState<Tab>('project');
  const [beamId, setBeamId] = useState<string | undefined>(project.beams[0]?.id);
  const [reportIds, setReportIds] = useState<string[]>([]);
  const beam = project.beams.find((b) => b.id === beamId) ?? project.beams[0];

  const openBeam = (id: string) => {
    setBeamId(id);
    setTab('beam');
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <header className="top">
        <div>
          <h1>Bjelkeapp</h1>
          <p>{project.name} · NS-EN 1995-1-1 + NA</p>
        </div>
        <nav className="tabs">
          <button className={tab === 'project' ? 'active' : ''} onClick={() => setTab('project')}>
            Prosjekt
          </button>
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
      <main>
        {tab === 'project' && (
          <ProjectPage
            key={project.id}
            api={api}
            analysis={analysis}
            onOpenBeam={openBeam}
            onReport={(ids) => {
              setReportIds(ids);
              setTab('report');
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {tab === 'beam' &&
          (beam ? (
            <BeamPage
              beam={beam}
              project={project}
              analysis={analysis}
              onChange={updateBeam}
              onProjectChange={setProject}
              onSelect={(id) => {
                setBeamId(id);
                window.scrollTo({ top: 0 });
              }}
            />
          ) : (
            <p className="hint">Prosjektet har ingen bjelker. Legg til en under Prosjekt.</p>
          ))}
        {tab === 'report' && (
          <ReportPage
            project={project}
            analysis={analysis}
            selectedIds={reportIds}
            onBack={() => setTab('project')}
          />
        )}
        {tab === 'materials' && <MaterialsPage />}
      </main>
    </>
  );
}
