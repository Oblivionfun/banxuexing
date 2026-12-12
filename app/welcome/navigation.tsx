"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, BookOpenText } from "lucide-react";
import { Wordmark } from "@/components/site/brand-bar";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const sections = [
  { id: "tools", title: "AI 学习工具" },
  { id: "course", title: "课堂体验" },
  { id: "visit", title: "机构合作" },
];

export function WelcomeNav({ canView }: { canView: boolean }) {
  const [active, setActive] = useState("top");
  useEffect(() => {
    const tools = document.getElementById("tools")!;
    const course = document.getElementById("course")!;
    const visit = document.getElementById("visit")!;
    function update() {
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      if (atEnd || visit.getBoundingClientRect().top <= 100) setActive("visit");
      else if (course.getBoundingClientRect().top <= 100) setActive("course");
      else if (tools.getBoundingClientRect().top <= 100) setActive("tools");
      else setActive("top");
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <nav className="site-width flex h-16 items-center justify-between gap-3 md:h-20" aria-label="官网导航">
        <Wordmark href="#top" onLight />
        <div className="hidden gap-8 md:flex lg:gap-11">
          {sections.map(({ id, title }) => (
            <a key={id} href={"#" + id} aria-current={active === id ? "location" : undefined}
              className="nav-section flex min-h-11 items-center text-ink-2 hover:text-brand aria-current:font-semibold aria-current:text-brand">
              {title}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-3 whitespace-nowrap text-sm sm:gap-6 sm:text-base">
          {canView ? (
            <Link href="/" className="py-3 text-brand">学习档案</Link>
          ) : (
            <Dialog>
              <DialogTrigger className="min-h-11 font-medium text-ink-2 hover:text-brand">学习档案</DialogTrigger>
              <DialogContent className="bg-surface p-6">
                <BookOpenText className="size-7 text-brand" aria-hidden />
                <DialogTitle className="text-xl">如何打开学习档案？</DialogTitle>
                <DialogDescription className="text-base leading-relaxed text-ink-2">
                  请在微信里点开工作人员发给您的专属链接。首次打开后，用同一浏览器访问伴学星即可查看。找不到链接时，请联系工作人员重新发送。
                </DialogDescription>
                <DialogClose asChild><Button>知道了</Button></DialogClose>
              </DialogContent>
            </Dialog>
          )}
          <Button asChild className="gap-1 px-3 text-sm sm:gap-2 sm:px-4 sm:text-base">
            <Link href="/admin">教务工作台 <ArrowUpRight /></Link>
          </Button>
        </div>
      </nav>
    </header>
  );
}
