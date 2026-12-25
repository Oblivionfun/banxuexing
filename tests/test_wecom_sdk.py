"""使用临时密钥与模拟企微 SDK，验证离线翻页与数据筛选。"""
import base64
import json
import unittest
from unittest.mock import Mock

from cryptography.hazmat.primitives.asymmetric import padding, rsa
from scripts.wecom_sdk import fetch_page


class SdkTest(unittest.TestCase):
    def setUp(self):
        self.sdk = Mock()
        self.sdk.Init.return_value = self.sdk.GetChatData.return_value = self.sdk.DecryptData.return_value = 0
        self.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        encrypted = self.key.public_key().encrypt(b"example", padding.PKCS1v15())
        self.cfg = dict(corp="example", secret="example", version=4, room="group", sender="teacher",
                        since=1735690000000, after="9007199254740993")
        self.record = dict(publickey_ver=4, encrypt_random_key=base64.b64encode(encrypted).decode(),
                           encrypt_chat_msg="example")
        self.message = dict(action="send", msgtype="text", msgtime=self.cfg["since"], roomid="group",
                            msgid="example", text={"content": "示例"}, **{"from": "teacher"})

    def test_filter(self):
        samples = [dict(self.message, roomid=""), dict(self.message, msgtime=1),
                   dict(self.message, msgtype="file"), dict(self.message, tolist=["private"]),
                   dict(self.message, **{"from": "parent"})]
        page = dict(errcode=0, chatdata=[dict(self.record, seq=int(self.cfg["after"]) + i + 1)
                                        for i in range(len(samples))])
        self.sdk.GetContentFromSlice.side_effect = [json.dumps(obj) for obj in [page, *samples]]
        result = fetch_page(self.sdk, self.cfg, self.key)
        self.assertEqual(result, dict(count=5, last="9007199254740998", messages=[self.message]))
        self.assertEqual(self.sdk.FreeSlice.call_count, 6)
        self.sdk.DestroySdk.assert_called_once()

    def test_invalid_version_or_seq(self):
        for record in [dict(self.record, seq=1), dict(self.record, seq=9007199254740994, publickey_ver=1)]:
            self.sdk.GetContentFromSlice.return_value = json.dumps(dict(errcode=0, chatdata=[record]))
            with self.assertRaises(ValueError):
                fetch_page(self.sdk, self.cfg, self.key)
        self.sdk.DecryptData.assert_not_called()


if __name__ == "__main__":
    unittest.main()
