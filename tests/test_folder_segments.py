import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from bilifav import server
from bilifav.api import RiskControlError


def page(ids, more, count=4):
    return {"info": {"id": 42, "title": "测试", "media_count": count},
            "medias": [{"id": i, "type": 2} for i in ids], "has_more": more}


class FolderSegmentsTest(unittest.TestCase):
    def setUp(self):
        stack = self.enterContext(tempfile.TemporaryDirectory())
        self.cache = Path(stack)
        self.enterContext(patch.object(server, "cache_dir", return_value=self.cache))
        self.enterContext(patch.object(server.CTX, "ensure_loaded"))
        self.enterContext(patch.object(server.CTX.client.s, "cookies", {"SESSDATA": "fixture"}))
        self.read = self.enterContext(patch.object(server.CTX.client, "fav_resource_list"))

    def segment(self, pages="1"):
        return server.api_folder_items({}, {"media_id": "42", "segment": "1", "pages": pages})

    def test_partial_is_persisted_separately_and_rechecked(self):
        self.read.side_effect = [page([1, 2], True), page([1, 2], True), page([3, 4], False)]
        result = self.segment()
        self.assertTrue(result["partial"])
        self.assertIsNone(server.read_folder_cache(42))
        result = self.segment()
        self.assertNotIn("partial", result)
        self.assertEqual([item["avid"] for item in server.read_folder_cache(42)["items"]], [1, 2, 3, 4])
        self.assertEqual([call.kwargs["pn"] for call in self.read.call_args_list], [1, 1, 2])
        self.assertTrue(all(call.kwargs["retries"] == 0 for call in self.read.call_args_list))

    def test_risk_stops_immediately_and_suppresses_more_reads(self):
        self.read.side_effect = [page([1, 2], True), RiskControlError(412), AssertionError("unexpected read")]
        result = self.segment("5")
        self.assertEqual(len(result["items"]), 2)
        self.assertIn("停止", result["message"])
        self.assertEqual(len(self.segment()["items"]), 2)
        self.assertEqual(self.read.call_count, 2)

    def test_shifted_page_does_not_become_complete_cache(self):
        self.read.side_effect = [page([1, 2], True), page([2, 1], True)]
        self.segment()
        self.assertTrue(self.segment()["changed"])
        self.assertIsNone(server.read_folder_cache(42))
