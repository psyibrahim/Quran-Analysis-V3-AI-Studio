import type { LabGroupDefinition } from '../data/labCatalog';

export function LabBadge({ group }: { group: LabGroupDefinition }) {
  return (
    <span className="lab-badge" data-tone={group.tone} aria-hidden="true">
      {typeof group.icon === 'string' ? <span className="lab-glyph font-heading">{group.icon}</span> : <group.icon />}
      <span>{group.number}</span>
    </span>
  );
}
