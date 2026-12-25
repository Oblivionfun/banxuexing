import { createHash } from "node:crypto";
import { z } from "zod";

const id = z.string().trim().min(1).max(256).regex(/^[^\s*,]+$/);
const config = z.object({
  WECOM_CORP_ID: id,
  WECOM_APP_SECRET: id,
  WECOM_CHAT_ID: id,
  WECOM_SENDER_ID: id,
});
const archiveConfig = config.extend({
  WECOM_ARCHIVE_SECRET: id,
  WECOM_ROOM_ID: id,
});
const group = z.object({
  group_chat: z.object({
    chat_id: id,
    member_list: z.array(z.object({ userid: id, type: z.union([z.literal(1), z.literal(2)]) })),
  }),
});
const consent = z.object({
  agreeinfo: z.array(z.object({
    // 企微群聊接口的字段名使用这个拼写。
    exteranalopenid: id,
    agree_status: z.literal("Agree"),
    status_change_time: z.number().int().positive().max(9999999999).optional(),
  })),
});

export async function probeWecom(
  mode: "group" | "archive",
  env: Record<string, string | undefined>,
  request: typeof fetch,
  tokens = new Map<string, { token: string; until: number }>(),
) {
  const parsed = (mode === "archive" ? archiveConfig : config).safeParse(env);
  if (!parsed.success) {
    return { ok: false, message: "请检查配置项 " + parsed.error.issues.map(issue => issue.path[0]).join("、") };
  }
  const { WECOM_CORP_ID: corp, WECOM_APP_SECRET: app, WECOM_CHAT_ID: chat, WECOM_SENDER_ID: teacher } = parsed.data;
  const archive = env.WECOM_ARCHIVE_SECRET?.trim();
  if (archive === app) return { ok: false, message: "客户联系和存档须使用独立凭据" };
  if (mode === "archive" && env.WECOM_ROOM_ID?.trim() !== chat) {
    return { ok: false, message: "群标识不一致，需核对客户群与存档群映射" };
  }

  let step = "客户联系应用凭据";
  let code: number | undefined;
  async function call(path: string, params: Record<string, string>, body?: object) {
    const url = new URL("https://qyapi.weixin.qq.com/cgi-bin/" + path);
    url.search = new URLSearchParams(params).toString();
    const res = await request(url, {
      redirect: "error", signal: AbortSignal.timeout(10000),
      ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
    if (!res.ok) throw new Error();
    const data: unknown = await res.json();
    const { errcode } = z.object({ errcode: z.number().int() }).parse(data);
    if (errcode !== 0) {
      code = errcode;
      if (code === 40014 || code === 42001) tokens.clear();
      throw new Error();
    }
    return data;
  }
  async function token(secret: string) {
    const key = createHash("sha256").update(JSON.stringify([corp, secret])).digest("hex");
    const cached = tokens.get(key);
    if (cached && cached.until > Date.now()) return cached.token;
    const result = await call("gettoken", { corpid: corp, corpsecret: secret });
    const data = z.object({ access_token: z.string().min(1), expires_in: z.number().int().optional() }).parse(result);
    if (data.expires_in && data.expires_in > 120) {
      tokens.set(key, { token: data.access_token, until: Date.now() + (data.expires_in - 120) * 1000 });
    }
    return data.access_token;
  }
  try {
    const access_token = await token(app);
    step = "客户群详情";
    const { group_chat } = group.parse(await call("externalcontact/groupchat/get",
      { access_token }, { chat_id: chat, need_name: 0 }));
    const members = group_chat.member_list;
    if (group_chat.chat_id !== chat || new Set(members.map(m => m.userid)).size !== members.length) {
      return { ok: false, message: "客户群标识或成员列表异常" };
    }
    if (!members.some(m => m.type === 1 && m.userid === teacher)) {
      return { ok: false, message: "未在群内企业成员中找到指定老师" };
    }
    const external = new Set(members.filter(m => m.type === 2).map(m => m.userid));
    if (!external.size) return { ok: false, message: "未找到外部联系人，请核对试点群" };
    if (mode === "group") return { ok: true, message: "已查到客户群及指定老师，未检查会话存档" };

    step = "存档应用凭据";
    const auth = { access_token: await token(archive!) };
    step = "存档生效成员";
    const result = await call("msgaudit/get_permit_user_list", auth, {});
    if (!z.object({ ids: z.array(id) }).parse(result).ids.includes(teacher)) {
      return { ok: false, message: "指定老师未在实际生效的存档列表中，请核对席位和开启范围" };
    }
    step = "群内外部联系人同意状态";
    const state = consent.safeParse(await call("msgaudit/check_room_agree", auth, { roomid: chat }));
    if (!state.success || !state.data.agreeinfo.every(entry => external.delete(entry.exteranalopenid)) || external.size) {
      return { ok: false, message: "外部联系人同意状态未全部核实，请核对同意情况、成员变化和标识映射" };
    }
    const changes = state.data.agreeinfo.map(entry => entry.status_change_time ?? 0);
    // 将本轮成员和最近同意时间绑定到管理员核对过的快照。顺序变化不触发停采。
    const fingerprint = createHash("sha256").update(JSON.stringify([
      corp, chat, teacher, members.map(m => JSON.stringify([m.userid, m.type])).sort(),
      state.data.agreeinfo.map(a => JSON.stringify([a.exteranalopenid, a.status_change_time])).sort(),
    ])).digest("hex");
    const since = changes.includes(0) ? undefined : Math.max(...changes) * 1000;
    return { ok: true, fingerprint, since, message: "本次查询中老师的存档已生效，群内外部联系人均匹配到同意记录" };
  } catch {
    // 上游错误、请求 URL 及响应体可能包含凭据或成员信息。
    return { ok: false, message: step + "核验失败" + (code === undefined ? "，请检查网络或响应格式" : "，企微错误码 " + code) };
  }
}
