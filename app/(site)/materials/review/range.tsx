"use client";

import Form from "next/form";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function Range({ end, today }: { end: string; today: string }) {
  const [value, setValue] = useState(end);
  const changed = value !== end;
  return <>
    <Form action="/materials/review" replace scroll={false} className="mt-5 flex flex-wrap items-end gap-3">
      <label className="min-w-0 text-sm font-medium text-ink-2">截止日期
        <input className="field mt-1" type="date" min="2000-01-01" max={today} required name="end"
          value={value} onChange={event => setValue(event.target.value)} />
      </label>
      <Button type="submit" variant={changed ? "default" : "outline"}>更新范围</Button>
      {changed ? <Button type="button" disabled>下载 21 天 PDF</Button> :
        <Button asChild><a href={`/api/reports/study?range=recent&end=${end}`}>下载 21 天 PDF</a></Button>}
    </Form>
    <p role="status" className="mt-2 text-sm text-warning">
      {changed && "下方仍显示原来的日期范围。请先更新范围，再下载 PDF。"}
    </p>
  </>;
}
