"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";

type Origin = {
  href: string;
  label: string;
  section: string;
  row: string;
  top: number;
  index: number;
};

const Origins = createContext<Record<string, Origin>>({});

function sectionOf(path: string) {
  if (path.startsWith("/materials")) return "/materials";
  if (path.startsWith("/subjects")) return "/subjects";
  if (path === "/schedule" || path === "/availability") return "/schedule";
  return "/";
}

function nameOf(path: string) {
  if (path === "/materials/review") return "学习回顾";
  if (path === "/materials") return "资料列表";
  if (path === "/schedule") return "课表";
  if (path === "/assignments") return "历次作业与准备";
  if (path.startsWith("/lessons/")) return "课程详情";
  if (path.startsWith("/subjects/")) return "科目详情";
  if (path === "/subjects") return "科目";
  return "今天";
}

function plainClick(event: MouseEvent) {
  return !event.defaultPrevented && event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

function rows(href: string) {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>("main a[href]"))
    .filter(link => link.href === href && link.getClientRects().length);
}

// 来源只保存在当前查看布局内，直接访问和刷新使用站内备用链接。
export function ReadingFlow({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [origins, setOrigins] = useState<Record<string, Origin>>({});
  const previous = useRef(path);

  function capture(event: MouseEvent) {
    if (!plainClick(event) || !(event.target instanceof Element)) return;
    const link = event.target.closest("main a[href]");
    if (!(link instanceof HTMLAnchorElement) || link.target || link.origin !== location.origin || link.hasAttribute("data-return")) return;
    const target = link.pathname;
    if (target === path || !/^\/(assignments|subjects\/[^/]+|lessons\/\d+|materials\/(review|\d+|courseware\/\d+))$/.test(target)) return;
    const origin: Origin = {
      href: path + location.search + location.hash, label: nameOf(path), section: origins[path]?.section ?? sectionOf(path),
      row: link.href, top: link.getBoundingClientRect().top, index: rows(link.href).indexOf(link),
    };
    const sibling = path.startsWith("/lessons/") && target.startsWith("/lessons/");
    if (sibling && !origins[path]) return;
    setOrigins(current => ({ ...current, [target]: sibling ? current[path] : origin }));
  }

  useLayoutEffect(() => {
    const origin = origins[previous.current];
    previous.current = path;
    if (!origin || origin.href !== path + location.search + location.hash) {
      // 客户端切页更新了地址，但浏览器未必同步 :target。按原文件名进入时明确定位并移交焦点。
      if (!/^#(file-[\w-]+|page-\d+)$/.test(location.hash)) return;
      const frame = requestAnimationFrame(() => {
        const target = document.getElementById(location.hash.slice(1));
        if (!target) return;
        const control = target.querySelector<HTMLElement>("button, a[href]") ?? target;
        control.focus({ preventScroll: true });
        target.scrollIntoView({ block: "nearest", behavior: "instant" });
      });
      return () => cancelAnimationFrame(frame);
    }
    const frame = requestAnimationFrame(() => {
      const links = rows(origin.row);
      const link = links[origin.index] ?? links[0];
      if (!link) return;
      link.focus({ preventScroll: true });
      window.scrollBy({ top: link.getBoundingClientRect().top - origin.top, behavior: "instant" });
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      link.classList.add("reading-return");
      link.addEventListener("animationend", () => link.classList.remove("reading-return"), { once: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [path, origins]);

  return <Origins.Provider value={origins}><div onClickCapture={capture}>{children}</div></Origins.Provider>;
}

export function useReadingSection() {
  const path = usePathname();
  return useContext(Origins)[path]?.section ?? sectionOf(path);
}

export function ReturnLink({ href, label }: { href: string; label: string }) {
  const router = useRouter();
  const path = usePathname();
  const origin = useContext(Origins)[path];
  return <Link data-return="" href={origin?.href ?? href}
    onClick={event => {
      if (!origin || !plainClick(event)) return;
      event.preventDefault();
      router.back();
    }}
    className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline">
    <ChevronLeft className="size-4" aria-hidden />返回{origin?.label ?? label}
  </Link>;
}
