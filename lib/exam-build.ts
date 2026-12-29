import { examSchema, type Exam, type ExamQuestion } from "@/lib/exam";
import { vectorQuestions } from "@/lib/vector-exam";

export function buildVectorExam(seed: number, level: Exam["level"], focus: string[], guided = false): Exam {
  return examSchema.parse({
    title: "平面向量坐标运算专项测试卷",
    minutes: 60,
    level,
    scope:
      "向量的线性运算、相等与共线，中点和定比分点，平行四边形及向量的模。限用坐标法，不涉及数量积、夹角和投影。",
    engine: guided ? "guided" : "vector",
    questions: vectorQuestions(seed, level, focus),
  });
}
export function assembleExam(title: string, scope: string, level: Exam["level"], questions: ExamQuestion[]) {
  return examSchema.parse({ title, scope, level, engine: "ai", minutes: 60, questions });
}
