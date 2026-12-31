'use client';
import { useMemo, useRef, useState } from 'react';
import { geoPath, geoAlbersUsa } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import us from 'us-atlas/states-albers-10m.json';

// US visitor map: states shaded by visitors (one hue, light to dark), towns as dots.
const CODES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico' };
export const stateName = (code) => CODES[code] || code;

const states = feature(us, us.objects.states).features;
const borders = mesh(us, us.objects.states, (a, b) => a !== b);
const path = geoPath();
// Same projection the pre-drawn map uses, so towns land in the right spot.
const proj = geoAlbersUsa().scale(1300).translate([487.5, 305]);

export default function UsMap({ regions, cities, unit = 'visitor', dotsNote = true }) {
  const [tip, setTip] = useState(null);
  const box = useRef(null);
  const at = (e, t, c) => { const r = box.current.getBoundingClientRect(); setTip({ x: e.clientX - r.left, y: e.clientY - r.top, t, c }); };
  const byName = useMemo(() => new Map(regions.map((r) => [stateName(r.k), r.c])), [regions]);
  const max = Math.max(1, ...regions.map((r) => r.c));
  const cmax = Math.max(1, ...cities.map((c) => c.c));
  const dots = cities.map((c) => ({ ...c, p: c.lat && c.lng ? proj([c.lng, c.lat]) : null })).filter((c) => c.p);
  const shade = (c) => (c ? `rgba(180,83,42,${(0.15 + 0.85 * Math.sqrt(c / max)).toFixed(2)})` : 'var(--map-empty, #EFE9E0)');
  return (
    <div className="us-map" ref={box} onMouseLeave={() => setTip(null)}>
      <svg viewBox="0 0 975 610" role="img" aria-label={`Map of ${unit}s by state`}>
        {states.map((f) => {
          const c = byName.get(f.properties.name) || 0;
          return <path key={f.id} d={path(f)} fill={shade(c)} className="um-state"
            onMouseMove={(e) => at(e, f.properties.name, c)} onClick={(e) => at(e, f.properties.name, c)} />;
        })}
        <path d={path(borders)} className="um-border" />
        {dots.map((c, i) => (
          <circle key={i} cx={c.p[0]} cy={c.p[1]} r={3.5 + 9 * Math.sqrt(c.c / cmax)} className="um-dot"
            onMouseMove={(e) => { e.stopPropagation(); at(e, `${c.k}${c.region ? `, ${c.region}` : ''}`, c.c); }} onClick={(e) => { e.stopPropagation(); at(e, `${c.k}${c.region ? `, ${c.region}` : ''}`, c.c); }} />
        ))}
      </svg>
      {tip && <div className="um-tip" style={{ left: tip.x, top: tip.y }}><strong>{tip.t}</strong><span>{tip.c} {unit}{tip.c === 1 ? '' : 's'}</span></div>}
      <div className="st-legend"><span className="muted small">Fewer {unit}s</span><span className="st-ramp" aria-hidden="true" /><span className="muted small">More</span>{dotsNote && <span className="small muted">· dots are towns</span>}</div>
    </div>
  );
}
