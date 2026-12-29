import "server-only";
import type { Scene, SceneContent, Stage } from "@openmaic/dsl";
import { createClassroomManifest, exportClassroomZip } from "@openmaic/exporter/zip";
import { blankPage, deckSchema, slidePages, type Deck } from "@/lib/courseware";
import { buildSlides } from "@/lib/services/courseware-pptx";
import { version } from "@/package.json";

/** 仅导出审核版教学内容。课堂包使用场内编号，不带档案、课程、任务号和错题记录。 */
export async function classroomManifest(deck: Deck) {
  const { title, pages } = deckSchema.parse(deck);
  const now = Date.now();
  const stage: Stage = { id: "classroom", name: title, languageDirective: "中文", createdAt: now, updatedAt: now };
  // 每页对应一个场景。先剔除解析页，让封面和讲义的页码与原生测验对齐。
  const slides = buildSlides(slidePages({
    title, pages: pages.map(({ heading, body }) => ({ ...blankPage, heading, body })),
  }));
  const scenes: Scene[] = slides.map((canvas, order): Scene => {
    const page = pages[order - 1];
    const base = { id: "scene-" + order, stageId: stage.id, order, title: page?.heading ?? title };
    if (page?.answer) {
      // OpenMAIC 以纯文本展示简答题及参考答案，不从解析推导客观题分数。
      return { ...base, type: "quiz", content: { type: "quiz", questions: [{
        id: "question-" + order, type: "short_answer", question: page.body,
        answer: [page.answer], hasAnswer: true,
      }] } };
    }
    // 幻灯片的富文本由 buildSlides 转义。讲者备注单独保留纯文本，供离线阅读。
    if (page) canvas.script = page.body;
    return { ...base, type: "slide", content: { type: "slide", canvas } };
  });
  return createClassroomManifest<SceneContent>(stage, scenes, { appVersion: version });
}

export async function renderClassroomZip(deck: Deck) {
  return exportClassroomZip(await classroomManifest(deck));
}
