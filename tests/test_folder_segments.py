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

    def test_short_final_page_is_kept_for_preview_after_reopening(self):
        self.read.side_effect = [page([1, 2], True), page([3], False)]
        result = self.segment("2")
        self.assertTrue(result["partial"])
        self.assertTrue(result["changed"])
        self.assertEqual([item["avid"] for item in result["items"]], [1, 2, 3])
        self.assertEqual(self.segment()["items"], result["items"])
        self.assertEqual(self.read.call_count, 2)
        self.assertIsNone(server.read_folder_cache(42))

    def test_empty_nonfinal_page_can_be_retried(self):
        self.read.side_effect = [page([], True), page([1, 2], False, count=2)]
        self.assertTrue(self.segment()["partial"])
        self.assertEqual(len(self.segment()["items"]), 2)
        self.assertEqual([call.kwargs["pn"] for call in self.read.call_args_list], [1, 1])

    def test_visible_list_requires_matching_first_and_last_pages(self):
        first, last = page([1, 2], True), page([3], False)
        self.read.side_effect = [first, last, first, page([9], False), first, last]
        self.assertTrue(self.segment("2")["can_use_visible"])
        query = {"media_id": "42", "segment": "1", "use_visible": "1"}
        self.assertTrue(server.api_folder_items({}, query)["partial"])
        verified = server.api_folder_items({}, query)
        self.assertTrue(verified["folder"]["count_mismatch"])
        self.assertEqual([row["avid"] for row in verified["items"]], [1, 2, 3])
        self.assertIsNone(server.read_folder_cache(42))

    def test_strict_online_read_rejects_empty_page_after_existing_items(self):
        client = server.CTX.client
        self.read.side_effect = [page([1, 2], True), page([], False)]
        with self.assertRaisesRegex(server.BiliError, "分页不完整"):
            client.fav_resource_all(42, strict=True)

    def test_empty_terminal_page_after_entries_cannot_enable_editing(self):
        self.read.side_effect = [page([1, 2], True), page([], False)]
        result = self.segment("2")
        self.assertTrue(result["partial"])
        self.assertFalse(result.get("can_use_visible"))
        self.assertIn("空页", result["message"])

    def test_large_folder_keeps_all_13232_returned_entries(self):
        reported, returned = 13_572, 13_232

        def short_response(media_id, *, pn, ps, retries):
            start = (pn - 1) * ps
            end = min(start + ps, returned)
            return page(range(start + 1, end + 1), end < returned, reported)

        self.read.side_effect = short_response
        previous = 0
        for _ in range(35):
            before = self.read.call_count
            result = self.segment("10")
            self.assertLessEqual(self.read.call_count - before, 12)  # Ten new pages, at most two rechecks.
            self.assertGreater(len(result["items"]), previous)
            previous = len(result["items"])
            if result.get("changed"):
                break
        self.assertEqual(previous, returned)
        self.assertTrue(result["partial"])
        self.assertTrue(result["changed"])
        self.assertTrue(result["can_use_visible"])
        self.assertIsNone(server.read_folder_cache(42))
