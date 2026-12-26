export type ResultChoice = { id: string; label: string };

/** Which result a video shows. */
export const ResultPicker = ({ id, results, picked }: { id: string; results: ResultChoice[]; picked?: string | null }) => (
  <div className="field min-w-0"><label htmlFor={id}>Result it shows <span className="font-normal text-muted">if any</span></label>
    <select id={id} name="result" defaultValue={picked ?? ""} className="input min-h-12"><option value="">No result</option>{results.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></div>
);
