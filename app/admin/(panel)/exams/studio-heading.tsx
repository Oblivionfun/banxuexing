import { useId } from "react";

// Adapted from AnythingBUAA's FilingArtwork (5ab7742). License in public/exam-art.
export function StudioHeading() {
  const clip = useId();
  const folder = (
    <image href="/exam-art/filing-base-light-v1.png" x="40" y="14" width="720" height="380" preserveAspectRatio="none" />
  );
  return (
    <header className="relative flex items-center justify-between gap-2 pb-4 sm:min-h-32 sm:pb-2">
      <div>
        <h1 className="relative inline-block text-2xl font-bold tracking-tight sm:text-3xl">
          AI 出题
          <svg viewBox="0 0 70 8" aria-hidden="true" className="absolute -right-1 -bottom-1 w-2/3 fill-brand">
            <path d="M1 6Q21 0 65 2L69 4Q31 3 3 7ZM28 6Q48 3 63 6Q48 5 32 7Z" />
          </svg>
        </h1>
        <p className="mt-3 text-sm text-ink-2 sm:mt-4 sm:text-base">
          用课堂反馈、笔记或例题，生成一份有针对性的练习。
        </p>
      </div>
      <svg viewBox="0 0 800 420" fill="none" aria-hidden="true"
        className="w-28 shrink-0 select-none sm:-my-3 sm:w-60 md:w-72">
        <defs><clipPath id={clip}><path d="M460 267Q460 263 466 261L587 238Q594 236 594 242L594 368L460 397Z" /></clipPath></defs>
        {folder}
        <g className="exam-hand">
          <image href="/exam-art/filing-hand-light-v1.png" x="270" y="-18" width="510" height="332" preserveAspectRatio="none" />
        </g>
        <g clipPath={"url(#" + clip + ")"}>{folder}</g>
      </svg>
    </header>
  );
}
