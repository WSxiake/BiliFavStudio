import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

from bilifav.api import BiliClient, Cancelled, RiskControlError
from bilifav.engine import CopyEngine, CopyOptions
from bilifav.state import CopyState


class LongCopyTest(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        self.client = BiliClient(delay=1.2)
        state = CopyState.new(Path(directory) / "copy.json", {"media_id": 12}, {"media_id": 34}, 1)
        self.engine = CopyEngine(self.client, state,
                                 CopyOptions(long_mode=True, read_pages=2, delay=4), Mock())

    def test_reads_in_batches_then_writes_in_source_order(self):
        def read(*args, pn, **kwargs):
            self.assertEqual(self.client._request_pace.stack[-1][0], 2)
            return {"medias": [{"id": pn, "bvid": f"BV{pn}", "title": f"Video {pn}"}], "has_more": pn < 3}

        def write(*args, **kwargs):
            self.assertEqual(self.client._request_pace.stack[-1][0], 4)

        self.client.fav_resource_list = Mock(side_effect=read)
        self.client.fav_deal = Mock(side_effect=write)
        self.engine.stop_flag.wait = Mock(return_value=False)
        self.assertEqual(self.engine.run(), "finished")
        self.engine.stop_flag.wait.assert_called_once_with(20)
        # Each addition goes to the front on B 站, so submit in reverse.
        self.assertEqual([call.args[0] for call in self.client.fav_deal.call_args_list], [3, 2, 1])
        self.assertEqual(self.client.delay, 1.2)

    def test_cancel_between_segments_keeps_checkpoint_without_writes(self):
        self.client.fav_resource_list = Mock(return_value={
            "medias": [{"id": 1, "bvid": "BV1", "title": "Video"}], "has_more": True,
        })
        self.client.fav_deal = Mock()
        self.engine.opts.read_pages = 1
        self.engine.stop_flag.wait = Mock(return_value=True)
        self.assertEqual(self.engine.run(), "cancelled")
        self.assertEqual(CopyState.load(self.engine.state.path).data["index"]["next_page"], 2)
        self.client.fav_deal.assert_not_called()

    def test_rate_limit_does_not_retry(self):
        self.client.s.request = Mock(return_value=Mock(status_code=429))
        with self.client.stop_on_rate_limit(), self.assertRaises(RiskControlError):
            self.client._request("GET", "https://api.bilibili.com/example")
        self.client.s.request.assert_called_once()
