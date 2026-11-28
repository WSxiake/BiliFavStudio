import unittest
from unittest.mock import patch
from bilifav import server

class VideoParts(unittest.TestCase):
    def test_parts_and_bad_response(self):
        valid={'pages':[{'cid':42,'page':1,'part':'一','duration':30},{'cid':43,'page':2,'part':'二','duration':60}]}
        with patch.object(server.CTX,'ensure_loaded'), patch.object(server.CTX.client,'video_detail',return_value=valid) as fetch:
            result=server.api_video_parts({}, {'bvid':'BV1234567890'})
            self.assertTrue(result['ok']); self.assertEqual([p['duration'] for p in result['parts']],[30,60]);fetch.assert_called_once()
        with patch.object(server.CTX,'ensure_loaded'), patch.object(server.CTX.client,'video_detail',return_value={'pages':[{'cid':42,'page':1,'duration':0}]}):
            self.assertFalse(server.api_video_parts({}, {'bvid':'BV1234567890'})['ok'])
    def test_invalid_id_no_request(self):
        with patch.object(server.CTX.client,'video_detail') as fetch:
            self.assertFalse(server.api_video_parts({}, {'bvid':'bogus'})['ok']);fetch.assert_not_called()

if __name__=='__main__':unittest.main()
