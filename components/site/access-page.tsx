import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Wordmark } from "./brand-bar";

export function AccessPage({ children }: { children: ReactNode }) {
  return (
    <div className="paper-grid min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Wordmark href="/welcome" onLight />
        <Link href="/welcome" className="inline-flex min-h-11 items-center gap-2 text-ink-2 hover:text-brand">
          <ArrowLeft className="size-4" />返回官网
        </Link>
      </header>
      <main className="mx-auto max-w-4xl px-4 pt-6 pb-12 sm:pt-20">
        <div className="grid overflow-hidden rounded-xl border border-rule bg-surface md:grid-cols-[2fr_3fr]">
          <div className="relative min-h-32 bg-brand md:min-h-[28rem]">
            <Image src="/covers/flight.webp" alt="" fill className="object-cover object-[78%_center]" />
          </div>
          <div className="self-center px-6 py-9 sm:p-12">{children}</div>
        </div>
      </main>
    </div>
  );
}
