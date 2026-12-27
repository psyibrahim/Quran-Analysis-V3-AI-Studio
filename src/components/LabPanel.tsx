import React, { memo } from 'react';
import { LabVisibility } from '../context/LabVisibility';
import { QuranCorpusContext, useQuranCorpus } from '../context/QuranCorpusContext';
import { StatisticalStandardsContext, useStatisticalStandards } from '../context/StatisticalStandardsContext';

type PanelProps = { active: boolean; children: React.ReactNode };

// Memo alone cannot stop a context update. Keep props and both data providers
// on the same render while hidden, then publish the latest values together.
// Render the transition to hidden so visibility effects can cancel pending work.
const LabSnapshot = memo(function LabSnapshot({
  active, corpus, standards, children,
}: PanelProps & {
  corpus: ReturnType<typeof useQuranCorpus>;
  standards: ReturnType<typeof useStatisticalStandards>;
}) {
  return (
    <div style={{ display: active ? 'block' : 'none' }} className="w-full max-w-full min-w-0">
      <QuranCorpusContext.Provider value={corpus}>
        <StatisticalStandardsContext.Provider value={standards}>
          <LabVisibility.Provider value={active}>{children}</LabVisibility.Provider>
        </StatisticalStandardsContext.Provider>
      </QuranCorpusContext.Provider>
    </div>
  );
}, (previous, next) => !previous.active && !next.active);

export function LabPanel({ active, children }: PanelProps) {
  const corpus = useQuranCorpus();
  const standards = useStatisticalStandards();
  return (
    <LabSnapshot active={active} corpus={corpus} standards={standards}>
      {children}
    </LabSnapshot>
  );
}
