import { fail, ok, runMcp } from "@/lib/mcp/http";
import { incoming, receive } from "@/lib/services/inbox";

export async function POST(request: Request) {
  return runMcp(request, async actor => {
    const length = Number(request.headers.get("content-length"));
    if (!length || length > 65536) return fail(413, "size", "请指定消息长度，单次不超过 64 KB");
    const data = incoming.parse(await request.json());
    return ok(receive(data, actor));
  });
}
