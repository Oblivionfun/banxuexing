import katex from "katex";
import { readingSections, type Exam } from "@/lib/exam";

export function renderFormula(latex: string) {
  if (
    latex.length > 650 ||
    /\\(?:href|includegraphics|html\w*|url|def|gdef|let|newcommand|renewcommand|require|class|style|color|rule|raisebox)\b/.test(
      latex,
    )
  )
    return null;
  try {
    return katex.renderToString(latex, {
      throwOnError: true,
      trust: false,
      strict: "error",
      maxExpand: 100,
      maxSize: 8,
      output: "htmlAndMathml",
    });
  } catch {
    return null;
  }
}
export function validMath(text: string) {
  return readingSections(text).every((block) =>
    block.math ? !!renderFormula(block.value) : !block.value.includes("$"),
  );
}
export function formulaError(exam: Exam) {
  for (const [i, q] of exam.questions.entries()) {
    if (![q.stem, ...q.options, q.answer, q.solution].every(validMath))
      return "第 " + (i + 1) + " 题的公式无法排版，请检查 $ 和 LaTeX 写法。";
  }
}
