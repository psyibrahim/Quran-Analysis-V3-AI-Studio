import React, { useId } from 'react';
import { ArrowDown, MousePointerClick } from 'lucide-react';
import type { PhoneticMakhrajBarId } from '../utils/phoneticRadarAdapter';

export type Region = PhoneticMakhrajBarId | 'khayshoom';

// Label and anchor positions share the sagittal drawing's coordinate system.
const points = [
  { id: 'khayshoom', name: 'الخيشوم', x: 215, y: 99, left: 62, top: 67, line: 'M215 99H162L126 67H62' },
  { id: 'shafatan', name: 'الشفتان', x: 149, y: 169, left: 54, top: 169, line: 'M149 169H54' },
  { id: 'lisan', name: 'اللسان', x: 231, y: 189, left: 84, top: 261, line: 'M231 189L155 261H84' },
  { id: 'jawf', name: 'الجوف', x: 217, y: 150, left: 452, top: 112, line: 'M217 150H338L376 112H452' },
  { id: 'halq', name: 'الحلق', x: 302, y: 222, left: 444, top: 247, line: 'M302 222H353L378 247H444' },
] as const;

export function MakharijMap({ region, select, summary, inspect }: {
  region: Region; select: (value: Region) => void; summary: string; inspect: () => void;
}) {
  const uid = useId();
  const fill = (name: string) => `url(#${uid}-${name})`;
  const highlight = (id: Region) => region === id ? fill('gold') : fill('tissue');

  return <section className="mk-map" aria-label="خريطة مخارج الحروف">
    <header><h3>خريطة النطق</h3><span><MousePointerClick size={16} /> اختر مخرجًا لاستكشافه</span></header>
    <div className="mk-plate">
      <svg aria-hidden="true" viewBox="0 0 520 320" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <defs>
          <linearGradient id={uid + '-skin'} x2="0.95" y2="0.2">
            <stop stopColor="#9ad9c6" stopOpacity=".36"/><stop offset=".65" stopColor="#78c5bb" stopOpacity=".14"/><stop offset="1" stopColor="#6db4ad" stopOpacity="0"/>
          </linearGradient>
          <linearGradient id={uid + '-outline'} x2="1" y2="0">
            <stop stopColor="#fff3d4"/><stop offset=".55" stopColor="#bae3d6"/><stop offset="1" stopColor="#88d1bd" stopOpacity="0"/>
          </linearGradient>
          <linearGradient id={uid + '-tissue'} x2=".35" y2="1">
            <stop stopColor="#6bb5a4"/><stop offset="1" stopColor="#27716e"/>
          </linearGradient>
          <linearGradient id={uid + '-gold'} x2=".25" y2="1">
            <stop stopColor="#ffe6ab"/><stop offset="1" stopColor="#c58141"/>
          </linearGradient>
          <pattern id={uid + '-hatch'} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
            <path d="M0 0V5" stroke="#e3f5dc" strokeOpacity=".23"/>
          </pattern>
        </defs>
        <g stroke="#a7d9c8" opacity=".2">
          <circle cx="260" cy="159" r="145" strokeDasharray="1 6"/>
          <circle cx="260" cy="159" r="132" strokeWidth=".6"/>
          <path d="M260 8V310M105 159H415" strokeDasharray="2 7"/>
          <path d="M114 154V164M406 154V164M255 14H265M255 304H265"/>
        </g>
        {/* Profile, mandible and neck */}
        <path d="M398 300Q353 240 390 166Q422 93 357 40Q302 -1 228 18Q167 31 163 69Q168 79 159 91L126 121Q118 132 134 136L150 138Q155 144 141 155Q133 162 145 166L153 168Q135 176 149 184Q164 188 157 202C144 232 176 243 216 235Q247 235 254 297Q310 315 398 300Z"
          fill={fill('skin')} stroke={fill('outline')} strokeWidth="2.3"/>
        <path d="M166 60Q190 21 250 25Q313 22 353 63Q306 40 275 57L231 49L176 78ZM322 87Q342 106 337 175T356 289L322 293Q312 254 321 195T322 87Z" fill={fill('hatch')}/>
        <path d="M184 53Q206 34 246 35Q294 35 318 54M163 88Q175 80 188 80M133 131Q139 126 150 131M170 222Q191 236 236 217L268 202M232 236Q265 232 275 290M338 127Q346 151 338 200Q330 248 351 277" stroke={fill('outline')} strokeWidth="1.2" opacity=".62"/>
        <path d="M179 181L173 206Q189 226 224 208L248 199Q221 201 200 190L191 177Z" fill={fill('hatch')} stroke="#acd6c8" strokeOpacity=".54"/>
        {/* Airway and nasal passage */}
        <path d="M282 113C305 121 308 155 295 183Q285 204 292 239L284 291H313Q309 268 316 235C324 189 332 115 301 88Z"
          fill={region === 'halq' ? fill('gold') : '#092e31'} stroke="#b6e2d6" strokeWidth="1.6"/>
        <path d="M155 125Q170 104 182 87Q209 57 264 70Q287 75 301 98L303 131Q293 116 270 117L187 119Q167 119 155 125Z"
          fill={highlight('khayshoom')} stroke="#d5e9d9" strokeWidth="1.6"/>
        <path d="M182 107Q192 89 230 80Q276 74 281 93Q282 102 273 100Q260 92 236 93M174 115Q219 96 264 104Q284 109 275 113L200 112" stroke="#144844" strokeWidth="3"/>
        <path d="M194 94Q241 65 270 83M198 108Q244 98 269 108" stroke="#f6f0cc" strokeOpacity=".65"/>
        {/* Oral cavity, soft palate, teeth and lips */}
        <path d="M145 167Q162 166 180 155Q225 118 274 144Q294 154 298 171L289 216Q246 172 183 181L145 171Z" fill={region === 'jawf' ? fill('gold') : '#0a3436'}/>
        <path d="M171 148Q183 117 226 122L269 122Q286 124 290 148Q293 162 284 160Q280 159 279 151Q270 133 227 133Q196 134 189 151Z" fill={fill('tissue')} stroke="#dfefda" strokeWidth="1.5"/>
        <path d="M171 145Q181 141 187 147L182 162Q178 165 172 162ZM174 187L175 174Q180 171 184 175L189 187Z" fill="#f7edd2" stroke="#e7d9b7"/>
        <path d="M141 155Q152 151 153 142Q164 149 170 156L170 162Q156 171 142 165Q136 162 141 155ZM145 177Q150 170 168 173L173 183Q149 193 145 177Z" fill={highlight('shafatan')} stroke="#f2e3bd" strokeWidth="1.6"/>
        {/* The tongue extends from the lower incisors to its root */}
        <path d="M188 172C183 163 198 164 208 162C236 155 263 155 279 174Q293 189 286 218L276 244Q266 208 239 204Q201 200 188 172Z"
          fill={highlight('lisan')} stroke={region === 'lisan' ? '#fff0c4' : '#b3e7cf'} strokeWidth="2"/>
        <path d="M192 169Q241 162 264 189Q276 202 276 228M204 174Q257 180 271 210M222 168Q277 155 282 199" stroke="#533e24" strokeOpacity=".35" strokeWidth="1.3"/>
        <path d="M275 254Q291 256 281 229Q302 243 288 264M316 255L301 263L316 267M316 273L302 278L315 281" stroke="#abd1bc" strokeWidth="1.5"/>
        {points.map(({ id, line, x, y }) => <g key={id} onClick={() => select(id)} className="mk-anchor">
          <path d={line} stroke={id === region ? '#ffda91' : '#e3f7eb'} strokeWidth={id === region ? 2 : 1.3} />
          <circle cx={x} cy={y} r="12" stroke={id === region ? '#ffe3a1' : '#d5ecda'} fill="#163f40" fillOpacity=".36"/>
          <circle cx={x} cy={y} r="6" stroke="#123b3a" strokeWidth="2" fill={id === region ? '#ffd689' : '#fff9e4'}/>
          <circle cx={x} cy={y} r="20" fill="transparent"/>
        </g>)}
      </svg>
      {points.map(p => <button key={p.id} type="button" aria-pressed={region === p.id}
        style={{ left: p.left / 5.2 + '%', top: p.top / 3.2 + '%' }}
        onClick={() => select(p.id)}>{p.name}</button>)}
    </div>
    <button className="mk-map-jump" type="button" onClick={inspect}>
      <span aria-live="polite">{summary}</span>
      <span>التفاصيل <ArrowDown size={15}/></span>
    </button>
  </section>;
}
