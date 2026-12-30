// Production assets only. Keep the source JSON and the synchronous default
// export used by both the application and module workers unchanged.
type Row = Record<string, unknown>;
type Chapter = { ayahs: Row[] };

function literal(value: unknown) {
  return JSON.stringify(value).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function corpusModule(json: string): string {
  const chapters: Chapter[] = JSON.parse(json);
  const plain = () => 'export default JSON.parse(' + literal(JSON.stringify(chapters)) + ');';
  const fields = Object.keys(chapters[0]?.ayahs[0] ?? {});
  const texts = ['textUthmani', 'textSimple'];
  const counts = new Map<string, number>();
  for (const chapter of chapters) {
    for (const verse of chapter.ayahs) {
      const keys = Object.keys(verse);
      if (keys.length !== fields.length || keys.some((key, i) => key !== fields[i])) return plain();
      for (const field of texts) {
        const text = verse[field];
        if (typeof text !== 'string') return plain();
        // Split on one literal space only. Empty pieces, marks, BOM and
        // controls are data. Do not apply the search or counting rules here.
        for (const piece of text.split(' ')) counts.set(piece, (counts.get(piece) ?? 0) + 1);
      }
    }
  }

  // One UTF-16 code unit per piece, shortest UTF-8 encodings first.
  // Never emit surrogates. Future corpora can fall back to plain JSON.
  const offset = 64;
  if (!counts.size || counts.size > 0xd800 - offset) return plain();
  const dictionary = [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)!);
  const codes = new Map(dictionary.map((piece, i) => [piece, String.fromCharCode(i + offset)]));
  const packed = chapters.map(chapter => ({
    ...chapter,
    ayahs: chapter.ayahs.map(verse => fields.map(field =>
      texts.includes(field)
        ? (verse[field] as string).split(' ').map(piece => codes.get(piece)).join('')
        : verse[field]
    )),
  }));
  const properties = fields.map((key, i) =>
    '[' + literal(key) + ']:' + (texts.includes(key) ? 'read(row[' + i + '])' : 'row[' + i + ']')
  );
  // Scope the temporary dictionary and packed rows to initialization.
  return `export default (()=>{
    const [dict,chapters]=JSON.parse(${literal(JSON.stringify([dictionary, packed]))});
    function read(ids){
      const parts=new Array(ids.length);
      for(let i=0;i<ids.length;i++) parts[i]=dict[ids.charCodeAt(i)-${offset}];
      return parts.join(" ");
    }
    for(const chapter of chapters) chapter.ayahs=chapter.ayahs.map(row=>({${properties.join(',')}}));
    return chapters;
  })();`;
}

// Store the lower triangle only when every mirrored pair is exactly equal.
export function symmetricMatrixModule(json: string): string | undefined {
  const matrix: number[][] = JSON.parse(json);
  if (!matrix.every((row, i) => row.length === matrix.length &&
    row.every((value, j) => Number.isFinite(value) && Object.is(value, matrix[j]?.[i])))) return;
  const triangle = matrix.map((row, i) => row.slice(0, i + 1));
  return `const rows=JSON.parse(${literal(JSON.stringify(triangle))});
    for(let i=0;i<rows.length;i++) for(let j=i+1;j<rows.length;j++) rows[i][j]=rows[j][i];
    export default rows;`;
}
