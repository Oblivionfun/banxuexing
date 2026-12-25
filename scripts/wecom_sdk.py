"""Linux 企业微信官方 C SDK v4 适配器。仅经父进程管道传输受限字段。"""
import base64
import ctypes as c
import json
import sys

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa


def bind(path):
    lib = c.CDLL(path)
    ptr, string, number = c.c_void_p, c.c_char_p, c.c_int
    for name, result, args in [
        ("NewSdk", ptr, []), ("DestroySdk", None, [ptr]),
        ("Init", number, [ptr, string, string, string]),
        ("NewSlice", ptr, []), ("FreeSlice", None, [ptr]),
        ("GetContentFromSlice", string, [ptr]),
        ("GetChatData", number, [ptr, c.c_ulonglong, c.c_uint, string, string, number, ptr]),
        ("DecryptData", number, [string, string, ptr]),
    ]:
        fn = getattr(lib, name)
        fn.argtypes, fn.restype = args, result
    return lib


def read_json(lib, fn, *args):
    buf = lib.NewSlice()
    if not buf:
        raise MemoryError()
    try:
        if fn(*args, buf) != 0:
            raise RuntimeError()
        return json.loads(lib.GetContentFromSlice(buf))
    finally:
        lib.FreeSlice(buf)


def fetch_page(lib, cfg, private_key):
    handle = lib.NewSdk()
    if not handle:
        raise MemoryError()
    try:
        if lib.Init(handle, cfg["corp"].encode(), cfg["secret"].encode(), b"") != 0:
            raise RuntimeError()
        after = int(cfg["after"])
        page = read_json(lib, lib.GetChatData, handle, after, 100, b"", b"", 15)
        if page["errcode"] != 0 or not isinstance(page["chatdata"], list):
            raise ValueError()
        messages = []
        last = after
        for item in page["chatdata"]:
            seq = item["seq"]
            if type(seq) is not int or not last < seq < 2**64 or item["publickey_ver"] != cfg["version"]:
                raise ValueError()
            # SDK 要求由企业自己的私钥解封该条消息的随机密钥。
            key = private_key.decrypt(base64.b64decode(item["encrypt_random_key"], validate=True),
                                      padding.PKCS1v15())
            msg = read_json(lib, lib.DecryptData, key, item["encrypt_chat_msg"].encode())
            last = seq
            if msg.get("roomid") != cfg["room"] or msg.get("from") != cfg["sender"]:
                continue
            if msg["msgtime"] < cfg["since"]:
                continue
            if (msg["action"], msg["msgtype"]) not in (("send", "text"), ("recall", "revoke")):
                continue
            allowed = {k: msg[k] for k in ("msgid", "roomid", "from", "msgtime", "action", "msgtype")}
            if msg["msgtype"] == "text":
                allowed["text"] = {"content": msg["text"]["content"]}
            else:
                allowed["revoke"] = {"pre_msgid": msg["revoke"]["pre_msgid"]}
            messages.append(allowed)
        return {"count": len(page["chatdata"]), "last": str(last), "messages": messages}
    finally:
        lib.DestroySdk(handle)


def main():
    cfg = json.load(sys.stdin.buffer)
    with open(cfg["keyFile"], "rb") as src:
        private_key = serialization.load_pem_private_key(src.read(), password=None)
    if not isinstance(private_key, rsa.RSAPrivateKey):
        raise ValueError()
    page = fetch_page(bind(cfg["sdk"]), cfg, private_key)
    print(json.dumps(page, ensure_ascii=True))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # 不输出 SDK 原始响应、消息内容、证书路径或底层异常。
        sys.exit(1)
