import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";
import { SubjectTag } from "@/components/subject-mark";
import { TeacherProfileView } from "@/components/site/teacher-profile";
import { teacherKinds, teacherKindName, type TeacherKind, type TeacherSubject, type PublishedTeacher } from "@/lib/teacher-directory";

export function TeacherFilter({ base, selected }: { base: "/admin/teachers" | "/teachers"; selected?: TeacherKind }) {
  return <nav className="mb-4 flex gap-1 border-b border-rule" aria-label="老师类型">
    {[{ value: "", label: "全部" }, ...teacherKinds].map(({ value, label }) => {
      const active = value === (selected ?? "");
      return <Link key={value}
        href={value ? base + "?kind=" + value : base}
        replace scroll={false}
        aria-current={active ? "page" : undefined}
        className={cn("inline-flex min-h-11 items-center border-b-2 px-3 text-sm transition-colors duration-150 sm:px-4",
          active ? "border-brand font-semibold text-brand" : "border-transparent text-ink-2 hover:text-ink")}>
        {label}
      </Link>;
    })}
  </nav>;
}

export function TeacherHeading({ name, kind, subjects }: { name: string; kind: TeacherKind; subjects: TeacherSubject[] }) {
  return <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 wrap-anywhere">
    <span className="text-lg font-semibold">{name}</span>
    <span className="text-sm text-ink-2">{teacherKindName(kind)}</span>
    {subjects.map(subject => <SubjectTag key={subject.id} name={subject.name} hue={subject.hue} />)}
  </span>;
}

export function TeacherDirectory({ teachers, subjects }: {
  teachers: (PublishedTeacher & { id: string })[];
  subjects: TeacherSubject[];
}) {
  return <div className="divide-y divide-rule rounded-lg border border-rule bg-surface">
    {teachers.map((teacher, i) => (
      <details key={teacher.id} className="group wrap-anywhere" open={i === 0}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 hover:bg-brand-tint/40 sm:px-6">
          <TeacherHeading name={teacher.name} kind={teacher.kind} subjects={subjects.filter(s => teacher.subjects.includes(s.id))} />
          <ChevronDown className="size-5 shrink-0 text-ink-3 transition-transform duration-150 group-open:rotate-180" aria-hidden />
        </summary>
        <div className="reading-enter mx-4 border-t border-rule pb-6 sm:mx-6">
          <TeacherProfileView profile={teacher.profile} />
        </div>
      </details>
    ))}
  </div>;
}
