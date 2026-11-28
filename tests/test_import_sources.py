import unittest
from unittest.mock import patch
from bilifav import server
from bilifav.api import RiskControlError

class ImportSources(unittest.TestCase):
 def test_up_page_normalization_and_no_retry(self):
  response={'page':{'count':31},'list':{'vlist':[{'aid':123,'bvid':'BV1234567890','title':'x','author':'u','length':'2:30','play':'--'}]}}
  with patch.object(server,'require_login',return_value=None), patch.object(server.CTX.client,'_request',return_value=response) as req:
   result=server.api_import_sources({}, {'kind':'up','mid':'55','page':'1'})
   self.assertTrue(result['ok']);self.assertTrue(result['has_more']);self.assertEqual(result['items'][0]['key'],'123:2');self.assertEqual(result['items'][0]['duration'],150)
   self.assertEqual(req.call_args.kwargs['retries'],0)
 def test_watch_later_only_read_and_skips_incomplete(self):
  response={'count':2,'list':[{'aid':123,'bvid':'BV1234567890','title':'x','duration':90},{'title':'invalid'}]}
  with patch.object(server,'require_login',return_value=None), patch.object(server.CTX.client,'_request',return_value=response) as req:
   result=server.api_import_sources({}, {'kind':'later'})
   self.assertTrue(result['ok']);self.assertEqual(result['skipped'],1);self.assertEqual(result['items'][0]['key'],'123:2');self.assertEqual(req.call_args.args[0],'GET')
 def test_risk_and_incomplete_response_stop(self):
  with patch.object(server,'require_login',return_value=None), patch.object(server.CTX.client,'_request',side_effect=RiskControlError(-352,'risk')) as req:
   self.assertFalse(server.api_import_sources({}, {'kind':'up','mid':'55','page':'1'})['ok']);self.assertEqual(req.call_count,1)
  with patch.object(server,'require_login',return_value=None), patch.object(server.CTX.client,'_request',return_value={'list':{}}):
   self.assertFalse(server.api_import_sources({}, {'kind':'up','mid':'55','page':'1'})['ok'])

if __name__=='__main__':unittest.main()
