export type StructuredSummary = {
  topic: string;
  summary: string;
  homework: string;
  prep: string;
};

type Section = "summary" | "homework" | "prep";

/** 小标题后面必须跟冒号、"是/为"或直接换行，避免把"练习册""作业完成得很好"误判成标题。 */
const HOMEWORK_HEADER =
  /^(?:课后|今日|今天的?|本节课?的?)?(?:作业|练习)(?:布置)?(?:如下)?\s*(?:[:：]|是|为|$)\s*(.*)$/;
const PREP_HEADER =
  /^(?:(?:下节课?|下次课?|下一节课?|下周)的?(?:准备|需要准备|要准备|请带|内容)?|课前准备|需要准备|请准备|准备)\s*(?:[:：]|$)\s*(.*)$/;
const SUMMARY_HEADER =
  /^(?:本节课?|今天|今日|本次|课堂)课?(?:内容|总结|小结|讲了|学习了|情况)\s*[:：]\s*(.*)$/;
const PREP_INLINE = /^(?:预习|复习|带上|请带|下节课?|下次课?)/;

/** 去掉序号和列表符号，并把"【作业】"这类方括号小标题统一成"作业："。 */
export function cleanLine(line: string): string {
  return line
    .trim()
    .replace(/^(?:\d+[.、．)）]|[-*•·])\s*/, "")
    .replace(/^[【\[]([^】\]]{1,12})[】\]]\s*/, "$1：")
    .trim();
}

/** 规则拆分：按"作业""下节课准备"等常见小标题把老师的总结分成三段。 */
export function parseTeacherSummary(raw: string): StructuredSummary {
  const sections: Record<Section, string[]> = { summary: [], homework: [], prep: [] };
  let current: Section = "summary";

  for (const original of raw.replace(/\r\n?/g, "\n").split("\n")) {
    const line = original.trim();
    if (!line) continue;
    const text = cleanLine(line);

    const homework = HOMEWORK_HEADER.exec(text);
    if (homework) {
      current = "homework";
      if (homework[1]) sections.homework.push(homework[1]);
      continue;
    }
    const prep = PREP_HEADER.exec(text);
    if (prep) {
      current = "prep";
      if (prep[1]) sections.prep.push(prep[1]);
      continue;
    }
    const summary = SUMMARY_HEADER.exec(text);
    if (summary) {
      current = "summary";
      if (summary[1]) sections.summary.push(summary[1]);
      continue;
    }
    if (current === "summary" && PREP_INLINE.test(text)) {
      sections.prep.push(text);
      continue;
    }
    sections[current].push(current === "summary" ? line : text);
  }

  return {
    topic: "",
    summary: sections.summary.join("\n"),
    homework: sections.homework.join("\n"),
    prep: sections.prep.join("\n"),
  };
}

/** 只建议显式标题里的要求，否定或存疑的原句留给教务核对。 */
export function assignmentSuggestions(raw: string) {
  return raw.split(/\r?\n/).flatMap(line => {
    const clean = cleanLine(line.replace(/\*\*/g, "").replace(/^\s*#{1,6}\s*/, ""));
    const heading = /^(布置作业|课后作业|作业布置|作业|下节课准备|下次课准备|下节准备)\s*[:：]\s*(.*)$/.exec(clean);
    if (!heading) return [];
    const field = heading[1].includes("准备") ? "prep" : "homework";
    const value = heading[2].trim();
    const none = /^(?:无|无作业|暂无|暂无作业|没有|没有作业|不布置(?:作业)?|无需准备)[。.!！]?$/.test(value);
    const uncertain = !value || /^(?:无|暂|待|没有|不|未|无需|不用|见|具体|另行)|[?？]/.test(value);
    return [{ field, original: clean, value, state: none ? "none" : uncertain ? "check" : "suggest" } as const];
  });
}
