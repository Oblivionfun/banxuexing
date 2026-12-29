import "katex/dist/katex.min.css";
import { readingSections } from "@/lib/exam";
import { renderFormula } from "@/lib/exam-math";

export function MathText({ text }: { text: string }) {
  return (
    <span className="whitespace-pre-line wrap-anywhere">
      {readingSections(text).map(({ value, math }, i) => {
        if (!math) return <span key={i}>{value}</span>;
        const html = renderFormula(value);
        // Only KaTeX markup enters this sink. Unrecognized or untrusted input stays plain text.
        return html ? (
          <span key={i} dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <span className="text-warning" key={i}>
            {value}
          </span>
        );
      })}
    </span>
  );
}
