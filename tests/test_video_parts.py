import unittest
from unittest.mock import patch

from bilifav import server


class VideoParts(unittest.TestCase):
    def _call(self, payload=None, bvid="BV1234567890"):
        with patch.object(server.CTX, "ensure_loaded"), \
             patch.object(server.CTX.client, "video_detail", return_value=payload) as fetch:
            result = server.api_video_parts({}, {"bvid": bvid})
        return result, fetch

    def test_parts_and_bad_response(self):
        valid = {"pages": [
            {"cid": 42, "page": 1, "part": "一", "duration": 30},
            {"cid": 43, "page": 2, "part": "二", "duration": 60},
        ]}
        with patch.object(server.CTX, "ensure_loaded"), \
             patch.object(server.CTX.client, "video_detail", return_value=valid) as fetch:
            result = server.api_video_parts({}, {"bvid": "BV1234567890"})
            self.assertTrue(result["ok"])
            self.assertEqual([p["duration"] for p in result["parts"]], [30, 60])
            self.assertEqual([p["page"] for p in result["parts"]], [1, 2])
            fetch.assert_called_once()

    def test_invalid_id_no_request(self):
        with patch.object(server.CTX.client, "video_detail") as fetch:
            self.assertFalse(server.api_video_parts({}, {"bvid": "bogus"})["ok"])
            fetch.assert_not_called()

    def test_single_part_and_title_is_bounded(self):
        payload = {"pages": [{"cid": 7, "page": 1, "part": "x" * 500, "duration": 12}]}
        result, fetch = self._call(payload)
        self.assertTrue(result["ok"])
        self.assertEqual(len(result["parts"]), 1)
        self.assertEqual(len(result["parts"][0]["title"]), 300)
        fetch.assert_called_once()

    def test_missing_or_broken_pages_fails_without_guessing(self):
        for payload in (
            {},
            {"pages": []},
            {"pages": None},
            {"pages": "not-a-list"},
            {"pages": [None]},
            {"pages": [{"cid": 42, "page": 1, "duration": 0}]},
            {"pages": [{"cid": 0, "page": 1, "duration": 30}]},
            {"pages": [{"cid": 42, "page": 0, "duration": 30}]},
            {"pages": [{"cid": 42, "page": 1}]},
            {"pages": [{"cid": "x", "page": 1, "duration": 30}]},
            {"pages": [{"cid": 42, "page": 1, "duration": -1}]},
        ):
            with self.subTest(payload=payload):
                result, _ = self._call(payload)
                self.assertFalse(result["ok"])
                self.assertIn("分 P", result["error"])

    def test_duplicate_cid_is_rejected(self):
        payload = {"pages": [
            {"cid": 42, "page": 1, "duration": 30},
            {"cid": 42, "page": 2, "duration": 30},
        ]}
        result, _ = self._call(payload)
        self.assertFalse(result["ok"])
        self.assertIn("分 P", result["error"])

    def test_client_error_is_returned_as_error(self):
        with patch.object(server.CTX, "ensure_loaded"), \
             patch.object(server.CTX.client, "video_detail", side_effect=RuntimeError("远程失败")):
            result = server.api_video_parts({}, {"bvid": "BV1234567890"})
        self.assertFalse(result["ok"])
        self.assertIn("RuntimeError", result["error"])

    def test_many_parts_preserve_order(self):
        pages = [{"cid": 1000 + i, "page": i + 1, "part": f"P{i + 1}", "duration": i + 1}
                 for i in range(500)]
        result, _ = self._call({"pages": pages})
        self.assertTrue(result["ok"])
        self.assertEqual(len(result["parts"]), 500)
        self.assertEqual([p["cid"] for p in result["parts"]], [1000 + i for i in range(500)])
        self.assertEqual([p["page"] for p in result["parts"]], list(range(1, 501)))
        self.assertEqual(sum(p["duration"] for p in result["parts"]), 500 * 501 // 2)

    def test_parts_endpoint_is_read_only(self):
        writes = ("fav_resource_sort", "fav_deal", "fav_batch_deal", "fav_batch_copy",
                  "fav_batch_del", "fav_move", "fav_clean")
        valid = {"pages": [{"cid": 42, "page": 1, "part": "一", "duration": 30}]}
        patches = [patch.object(server.CTX.client, name, side_effect=AssertionError(f"write API called: {name}"))
                   for name in writes]
        with patch.object(server.CTX, "ensure_loaded"), \
             patch.object(server.CTX.client, "video_detail", return_value=valid):
            for item in patches:
                item.start()
            try:
                result = server.api_video_parts({}, {"bvid": "BV1234567890"})
            finally:
                for item in patches:
                    item.stop()
        self.assertTrue(result["ok"])


if __name__ == "__main__":
    unittest.main()
