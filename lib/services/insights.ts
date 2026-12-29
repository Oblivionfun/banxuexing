import "server-only";
import { listStudySources, listSubjects } from "@/lib/queries";
import { analyzeWindow, periodBounds, type StudyWindow } from "@/lib/insights";
import { approvedExcerpts } from "@/lib/insight-brief";
import { cleanText } from "@/lib/services/exam";

export function insightData(scope: StudyWindow) {
  const { before, end } = periodBounds(scope);
  const subjects = listSubjects().map(({ id, name, teacherName, hue }) => ({ id, name, teacherName, hue }));
  const sources = listStudySources(before, end);
  const snapshot = analyzeWindow(sources, subjects, scope);
  const excerpts = approvedExcerpts(snapshot.rows, subjects, cleanText());
  const assessments = sources.assessments.filter(
    (a) => a.date >= snapshot.start && (!scope.subjectId || scope.subjectId === a.subjectId),
  );
  return { snapshot, excerpts, subjects, assessments };
}
