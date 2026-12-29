import { randomUUID } from "node:crypto";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUp, BookOpenText, CirclePlay } from "lucide-react";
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

export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const initial = labOptions(await searchParams);
  const canView = await isViewer();
  return (
    <div id="top" className="welcome bg-surface">
      <WelcomeNav canView={canView} />
      <main>
        <section className="flight relative isolate overflow-hidden bg-brand text-white">
          <Image src="/covers/flight.webp" alt="" width={2060} height={763} preload
            className="flight-art absolute -z-20" />
          <div className="site-width">
            <h1 className="text-hero font-semibold tracking-tight">
              让每一节课，<br />都有清晰的记录
            </h1>
            <p className="mt-5 max-w-md text-white/95 lg:text-lg">
              这节课学了什么，哪里容易错？<br />回看老师的讲解，再试一道相似的题。
            </p>
            <div className="mt-7 flex flex-wrap gap-3 sm:mt-9">
              <Button asChild size="lg" className="bg-surface text-brand hover:bg-brand-tint active:bg-brand-tint">
                {canView
                  ? <Link href="/"><BookOpenText />返回学习档案</Link>
                  : <a href="#course">体验一节课 <ArrowRight /></a>}
              </Button>
              <Button asChild size="lg" className="border-white/60 bg-brand/25 text-white hover:bg-white/15 active:bg-white/20">
                {canView
                  ? <a href="#course">体验一节课</a>
                  : <a href="#tools"><CirclePlay className="size-5" />试一道题</a>}
              </Button>
            </div>
          </div>
        </section>
        <LessonDemo />
        <LearningLab initial={initial} />
        <section className="border-y border-rule bg-brand-tint">
          <div className="site-width flex flex-wrap items-center justify-between gap-5 py-9 sm:py-12">
            <div>
              <p className="text-sm font-medium text-brand">互动数学　/　高中示例</p>
              <h2 className="mt-2 text-xl font-semibold sm:text-2xl">从课堂笔记到一份专项卷</h2>
              <p className="mt-2 text-ink-2">移动两个点，看懂向量的模。按两次课的重点试做一套题。</p>
            </div>
            <Button asChild size="lg"><Link href="/welcome/vectors">体验向量课堂 <ArrowRight/></Link></Button>
          </div>
        </section>
        <section id="visit" tabIndex={-1} className="site-width grid gap-8 py-12 lg:grid-cols-[4fr_5fr] lg:gap-24 lg:py-20">
          <div>
            <h2 className="text-xl font-semibold sm:text-2xl">预约机构演示</h2>
            <p className="mt-3 max-w-sm text-ink-2">想了解多科排课、课后反馈或复习备课？选一个关心的场景，我们会联系您约定演示时间。</p>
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
