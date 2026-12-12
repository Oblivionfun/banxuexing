import { randomUUID } from "node:crypto";
import Image from "next/image";
import { ArrowRight, ArrowUp, BookOpenText, CalendarDays, CirclePlay, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isViewer } from "@/lib/auth";
import { LessonDemo, RequestForm } from "./experience";
import { LearningLab } from "./lab";
import { labOptions } from "@/lib/lab";
import { WelcomeNav } from "./navigation";
import "./welcome.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "教务管理与学习档案",
  description: "从一周课表到课后反馈，体验伴学星怎样帮教务整理资料，让家庭了解学习进展。",
};

const features = [
  { icon: CalendarDays, title: "多科排课", detail: "汇总老师的空闲时间，提前发现课程冲突。" },
  { icon: NotebookPen, title: "课后反馈", detail: "整理课堂纪要、作业和下节准备。" },
  { icon: BookOpenText, title: "学习档案", detail: "按科目找回课堂记录、试卷和复习资料。" },
];

export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const initial = labOptions(await searchParams);
  return (
    <div id="top" className="welcome bg-surface">
      <WelcomeNav canView={await isViewer()} />
      <main>
        <section className="flight relative isolate overflow-hidden bg-brand text-white">
          <Image src="/covers/flight.webp" alt="" width={2060} height={763} preload
            className="flight-art absolute -z-20" />
          <div className="site-width">
            <h1 className="text-hero font-semibold tracking-tight">
              让每一节课，<br />都有清晰的记录
            </h1>
            <p className="mt-5 max-w-md text-white/95 lg:text-lg">
              从一道错题到下一次复测，<br />让老师的讲解变成孩子能动手做的练习。
            </p>
            <div className="mt-7 flex gap-3 sm:mt-9">
              <Button asChild size="lg" className="bg-surface text-brand hover:bg-brand-tint active:bg-brand-tint">
                <a href="#tools"><CirclePlay className="size-5" />试一道题</a>
              </Button>
              <Button asChild size="lg" className="border-white/60 bg-brand/25 text-white hover:bg-white/15 active:bg-white/20">
                <a href="#visit">预约演示 <ArrowRight /></a>
              </Button>
            </div>
          </div>
        </section>
        <section aria-label="产品功能" className="site-width grid gap-6 py-9 md:grid-cols-3 md:gap-0 md:divide-x md:divide-rule lg:py-14">
          {features.map(({ icon: Icon, title, detail }) => (
            <div key={title} className="flex gap-4 md:block md:px-7 md:first:pl-0 md:last:pr-0 lg:flex lg:px-10">
              <Icon className="mt-0.5 mb-2 size-7 shrink-0 text-brand" strokeWidth={1.6} aria-hidden />
              <div>
                <h2 className="text-lg font-semibold">{title}</h2>
                <p className="mt-1.5 max-w-xs text-ink-2">{detail}</p>
              </div>
            </div>
          ))}
        </section>
        <LearningLab initial={initial} />
        <div className="site-width flex justify-center py-4"><a href="#course" className="py-3 font-medium text-brand">体验一节课</a></div>
        <LessonDemo />
        <section id="visit" className="site-width grid gap-8 py-14 lg:grid-cols-[4fr_5fr] lg:gap-24 lg:py-24">
          <div>
            <h2 className="text-2xl font-semibold sm:text-3xl">预约机构演示</h2>
            <p className="mt-4 max-w-sm text-ink-2">想看看机构里的日常工作怎么做？选一个关心的场景，我们会联系您约定演示时间。</p>
          </div>
          <RequestForm requestKey={randomUUID()} />
        </section>
      </main>
      <footer className="border-t border-rule">
        <div className="site-width flex flex-wrap items-center justify-between gap-x-5 py-5 text-sm text-ink-2">
          <span>家庭找老师 · 微信小程序「学霸伴学星球」</span>
          <a className="inline-flex min-h-11 items-center gap-2 text-brand" href="#top">回到顶部 <ArrowUp className="size-4" /></a>
        </div>
      </footer>
    </div>
  );
}
