const ROWS = [
  ["Usable input, real neutral result", "Included at its value, even if 50", "Included"],
  ["No usable input (no headlines, too little news, no comparable financial years)", "Left out, weights rescaled", "Could be included at 50"],
  ["Provider or AI check failed", "Left out, weights rescaled", "Left out or included at 50"],
  ["Some years missing", "Scored from the years that can be compared", "Same"],
]

export function DecisionTable() {
  return (
    <div className="overflow-x-auto border border-border rounded-[6px]">
      <table className="w-full font-sans text-[13px] text-left">
        <thead>
          <tr className="border-b border-border">
            {["Input", "New runs (formula 2)", "Older runs (formula 1)"].map((heading) => (
              <th key={heading} scope="col" className="px-3 py-3 font-medium text-text-secondary text-[11px] uppercase tracking-[0.06em] align-top">{heading}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([input, current, older]) => (
            <tr key={input} className="border-b border-border last:border-0 align-top">
              <th scope="row" className="px-3 py-3 font-normal text-text-primary">{input}</th>
              <td className="px-3 py-3 text-text-secondary">{current}</td>
              <td className="px-3 py-3 text-text-secondary">{older}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
