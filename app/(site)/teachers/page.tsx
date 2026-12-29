import type { Metadata } from "next";
import { ReturnLink } from "@/components/site/reading-flow";
import { TeacherDirectory, TeacherFilter } from "@/components/teacher-directory";
import { requireViewer } from "@/lib/auth";
import { listPublishedTeachers, listSubjects } from "@/lib/queries";
import { teacherFilter } from "@/lib/teacher-directory";

export const metadata: Metadata = { title: "老师介绍" };

export default async function TeachersPage({ searchParams }: PageProps<"/teachers">) {
  await requireViewer();
  const kind = teacherFilter((await searchParams).kind);
  const subjects = listSubjects().map(({ id, name, hue }) => ({ id, name, hue }));
  const teachers = listPublishedTeachers(subjects).filter(teacher => !kind || teacher.kind === kind);
  return <div className="mx-auto max-w-3xl">
    <ReturnLink href="/subjects" label="科目" />
    <h1 className="mb-3 text-2xl font-semibold">老师介绍</h1>
    <TeacherFilter base="/teachers" selected={kind} />
    <div className="reading-enter" key={kind ?? "all"}>
      {teachers.length ? <TeacherDirectory teachers={teachers} subjects={subjects} />
        : <p className="py-5 text-ink-2">{kind ? "暂时没有这类老师的介绍。" : "教务发布后，这里会显示老师的介绍。"}</p>}
    </div>
  </div>;
}
