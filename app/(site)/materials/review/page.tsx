import { hasNotes } from "@/lib/lesson";
import { ReturnLink } from "@/components/site/reading-flow";
import { WeChatDownloadHint } from "@/components/site/wechat-hint";
import { companionReportUpdatedAt } from "@/lib/services/companion-report";
import { Range } from "./range";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { requireViewer } from "@/lib/auth";
import { getCompanionReportSource, latestCompletedDate } from "@/lib/queries";
import { period } from "@/lib/study";
import { addDays, formatDateTime, isDateString, todayKey, toMinutes } from "@/lib/time";

export const metadata = { title: "21 天学习回顾" };

export default async function ReviewPage({ searchParams }: PageProps<"/materials/review">) {
  await requireViewer();
  const today = todayKey();
  const choice = (await searchParams).end;
  const end = typeof choice === "string" && isDateString(choice) && choice <= today && choice >= "2000-01-01" ? choice : today;
  const { lessons, practice } = getCompanionReportSource(end);
  const latest = !lessons.length ? latestCompletedDate(today) : undefined;
  const report = companionReportUpdatedAt();
  const minutes = lessons.reduce((n, l) => n + toMinutes(l.endTime) - toMinutes(l.startTime), 0);
  return <div className="mx-auto max-w-4xl">
    <ReturnLink href="/materials" label="资料" />
    <h1 className="text-2xl font-semibold">21 天学习回顾</h1>
    <p className="mt-2 text-ink-2">{period(end).start} 至 {end}，按北京时间统计已完成课程。</p>
    <Range key={end} end={end} today={today} />
    <WeChatDownloadHint />
    {lessons.length > 0 ? <section key={end} className="reading-enter mt-5 rounded-lg bg-brand p-6 text-white">
      <h2 className="text-xl font-semibold">完成 {lessons.length} 节课，共 {minutes} 分钟</h2>
      <p className="mt-2">覆盖 {new Set(lessons.map(l => l.subject)).size} 科，已填写 {lessons.filter(hasNotes).length} 份纪要。</p>
      <div className="mt-5 grid grid-cols-7 gap-2 sm:grid-cols-21">
        {Array.from({ length: 21 }, (_, i) => {
          const day = addDays(end, i - 20);
          const count = lessons.filter(l => l.date === day).length;
          const label = day + " 共 " + count + " 节";
          return <span key={day} title={label} aria-label={label} className={`rounded-md py-2 text-center text-sm ${count ? "bg-surface font-semibold text-brand" : "bg-white/10"}`}>{day.slice(-2)}</span>;
        })}
      </div>
      <p className="mt-2 text-sm">白底为上课日，按日期从左向右排列。</p>
    </section> : <section className="mt-5 rounded-lg border border-rule bg-surface p-5">
      <h2 className="font-semibold">这 21 天没有已完成的课程</h2>
      {latest && <Link replace href={`/materials/review?end=${latest}`} className="inline-flex min-h-11 items-center text-brand">
        查看截至 {latest} 的回顾 →
      </Link>}
    </section>}
    <section className="my-6 border-y border-rule py-4">
      <h2 className="font-semibold">全年陪伴方案</h2>
      <p className="mt-1 text-sm text-ink-2">全年方案不受上方截止日期影响。{report && "存档版更新于 " + formatDateTime(report) + "。"}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Button asChild variant="outline"><a href="/api/reports/study?range=year">生成最新全年方案</a></Button>
        {report && <Button asChild variant="outline"><a href="/api/reports/companion">下载存档版 PDF</a></Button>}
      </div>
    </section>
    {!!practice.length && <section className="mt-7">
      <h2 className="text-lg font-semibold">复测与待复习</h2>
      {practice.map(p => <Link key={p.deckId + "-" + p.page} href={`/materials/courseware/${p.deckId}#page-${p.page}`}
        className="block border-b border-rule py-3 text-brand wrap-anywhere">{p.heading} · {p.date ? p.date + (p.correct ? " 已答对" : " 需再练") : "待复测"} {p.note}</Link>)}
    </section>}
    {!!lessons.length && <h2 className="mt-8 text-lg font-semibold">回到课堂</h2>}
    {lessons.reverse().map(l => <Link key={l.id} href={`/lessons/${l.id}`} className="mt-3 block rounded-lg border border-rule bg-surface p-5 wrap-anywhere">
      <span className="text-sm text-ink-2">{l.date}　{l.startTime}–{l.endTime}　{l.teacher}</span>
      <h3 className="my-2 font-semibold text-brand">{l.subject}　{l.topic || "查看课程"}</h3>
      <p className="line-clamp-3">{l.summaryMd || l.homework || l.prep || "待补纪要"}</p>
      {l.attachments.length > 0 && <p className="mt-2 text-ink-2">课堂资料 {l.attachments.length} 份</p>}
    </Link>)}
  </div>;
}
