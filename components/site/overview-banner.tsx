import Image from "next/image";
import type { ReactNode } from "react";

export function OverviewBanner({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="relative isolate mb-7 overflow-hidden rounded-xl bg-brand px-5 py-6 text-white sm:px-8 sm:py-9">
      <Image src="/covers/flight.webp" alt="" fill className="-z-20 object-cover object-[82%_45%]" />
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-brand-hover via-brand-hover/90 to-brand/30 sm:via-brand-hover/60 sm:to-transparent" />
      <div className="max-w-[85%] sm:max-w-[65%]">
        <h1 className="text-xl font-semibold wrap-anywhere sm:text-2xl">{title}</h1>
        <div className="mt-2 text-white/95">{children}</div>
      </div>
    </header>
  );
}
