import {useTranslations} from "next-intl";

export function resultKey(value:string) {
  if (["დადებითი","Positive","Положительный"].includes(value)) return "positive";
  if (["უარყოფითი","Negative","Отрицательный"].includes(value)) return "negative";
  return null;
}

// Older labs may contain free text. Never discard a cell when a pasted
// separator or a line break makes the saved report ambiguous.
export function labGrid(report: string) {
  const [columns, ...rows] = report.split(/\r?\n/).map(line => line.split(" | "));
  if (columns.length < 2 || !rows.length || rows.some(row => row.length !== columns.length)) return null;
  return { columns, rows };
}

export function LabReport({report}: {report: string}) {
  const t = useTranslations("visit");
  const grid = labGrid(report);
  if (!grid) return <div className="whitespace-pre-wrap break-words">
    {report.split("\n").map((line, i) =>
      <div key={i} className={/[↑↓]/.test(line) ? "text-red-600 font-bold" : ""}>{line || "\u00a0"}</div>)}
  </div>;
  const {columns, rows: resultRows} = grid;
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr>
          {columns.map((c, i) => (
            <th key={i} className="p-2 bg-slate-50">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {resultRows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td
                key={j}
                className={
                  "p-2 border-b border-gray-200 " +
                  (j === 1 && (/[↑↓]$/.test(c) || resultKey(c)==="positive") ? "font-bold text-red-600" : j===1 && resultKey(c)==="negative" ? "font-bold text-emerald-700" : "")
                }
              >
                {j===1 && resultKey(c) ? t(resultKey(c)!) : c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
