import hashlib
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from bilifav import server, updater
from bilifav.engine import UpCopyEngine, CopyOptions
from bilifav.state import CopyState


class NewFeatures(unittest.TestCase):
    def test_up_index_reads_complete_before_write(self):
        with tempfile.TemporaryDirectory() as d:
            client = Mock()
            rows = [{'aid': i, 'bvid': f'BV{i:010}', 'title': f'video {i}'} for i in range(1, 1000)]
            client._request.side_effect = lambda *a, **kw: {
                'page': {'count': len(rows)}, 'list': {'vlist': rows[(kw['params']['pn']-1)*30:kw['params']['pn']*30]}}
            state = CopyState.new(Path(d)/'s.json', {'media_id':-12, 'uid':12}, {'media_id':7}, 1)
            engine = UpCopyEngine(client, state, CopyOptions(), lambda e: None)
            engine.build_index()
            self.assertEqual(len(state.items), 999)
            self.assertTrue(state.data['index']['complete'])
            client.fav_deal.assert_not_called()
            self.assertEqual(client._request.call_count, 34)

    def test_up_changed_stops_before_write(self):
        with tempfile.TemporaryDirectory() as d:
            client = Mock()
            client._request.side_effect = [
                {'page':{'count':31},'list':{'vlist':[{'aid':i,'bvid':f'BV{i:010}','title':'x'} for i in range(1,31)]}},
                {'page':{'count':32},'list':{'vlist':[]}}]
            state = CopyState.new(Path(d)/'s.json', {'media_id':-12,'uid':12}, {'media_id':7}, 1)
            engine = UpCopyEngine(client, state, CopyOptions(), lambda e: None)
            self.assertEqual(engine.run(), 'stopped')
            self.assertFalse(state.data['index']['complete'])
            client.fav_deal.assert_not_called()

    def test_watchlater_checks_current_list_before_removal(self):
        class Hub:
            def start(self, kind, label, work):
                self.result = work(self); return True, 'started'
            def attach(self, c): pass
            def emit(self, e): pass
            def log(self, *a): pass
        hub = Hub()
        with patch.object(server, 'require_login', return_value=None), patch.object(server, 'HUB', hub), \
             patch.object(server.CTX.client, 'toview_list', return_value=[{'aid':1}]), \
             patch.object(server.CTX.client, 'toview_remove') as remove:
            server.api_watchlater_remove({'aids':[1,2]}, {})
            self.assertFalse(hub.result['ok'])
            remove.assert_not_called()

    def test_watchlater_partial_error_stops(self):
        class Hub:
            def start(self, kind, label, work): self.result=work(self); return True, 'started'
            def attach(self, c): pass
            def emit(self, e): pass
            def log(self, *a): pass
        hub = Hub()
        with patch.object(server, 'require_login', return_value=None), patch.object(server, 'HUB', hub), \
             patch.object(server.CTX.client, 'toview_list', return_value=[{'aid':1},{'aid':2},{'aid':3}]), \
             patch.object(server.CTX.client, 'toview_remove', side_effect=[None, RuntimeError('fail')]) as remove:
            server.api_watchlater_remove({'aids':[1,2,3]}, {})
            self.assertFalse(hub.result['ok'])
            self.assertIn('已移除 1 条',hub.result['message'])
            self.assertEqual(remove.call_count,2)

    def test_update_requires_exact_release_url_and_hash(self):
        self.assertEqual(updater.version_tuple('v1.1'), (1, 1, 0))
        self.assertEqual(updater.version_tuple('1.1.0'), (1, 1, 0))
        asset = {'name':'BiliFav-Studio-Setup-v2.1.0.exe', 'size':3,
                 'digest':'sha256:'+hashlib.sha256(b'abc').hexdigest(),
                 'browser_download_url':'https://github.com/WSxiake/BiliFavStudio/releases/download/v2.1.0/BiliFav-Studio-Setup-v2.1.0.exe'}
        response = Mock(); response.json.return_value={'tag_name':'v2.1.0','assets':[asset]}
        with patch.object(updater.requests, 'get', return_value=response):
            self.assertTrue(updater.latest('2.0.1')['can_install'])
            asset['browser_download_url']='https://example.com/malicious.exe'
            self.assertFalse(updater.latest('2.0.1')['can_install'])

    def test_recent_versions_skip_invalid_and_preserve_notes(self):
        asset = {'name':'BiliFav-Studio-Setup-v1.1.exe', 'size':3,
                 'digest':'sha256:'+hashlib.sha256(b'abc').hexdigest(),
                 'browser_download_url':'https://github.com/WSxiake/BiliFavStudio/releases/download/v1.1/BiliFav-Studio-Setup-v1.1.exe'}
        response=Mock(); response.json.return_value=[{'tag_name':'v1.1','assets':[asset],'body':'更新说明'}, {'tag_name':'weird'}]
        with patch.object(updater.requests,'get',return_value=response):
            rows=updater.recent('1.12.0')
        self.assertEqual(len(rows),1); self.assertTrue(rows[0]['downgrade']); self.assertEqual(rows[0]['notes'],'更新说明')

    def test_update_check_returns_version_string_not_release_flag(self):
        with patch.object(updater, 'latest', return_value={'version':'v1.13','current':False,'available':True}):
            result = server.api_update_check({}, {})
        self.assertTrue(result['ok'])
        self.assertEqual(result['current'], server.__version__)
        self.assertIsInstance(result['current'], str)

    def test_downgrade_requires_explicit_confirmation(self):
        info={'version':'v1.1','current':False,'can_install':True,'downgrade':True}
        with patch('sys.frozen',True,create=True), patch.object(updater,'recent',return_value=[info]), patch.object(updater,'download') as download:
            result=server.api_update_install({'version':'v1.1'}, {})
        self.assertFalse(result['ok']); download.assert_not_called()

if __name__ == '__main__': unittest.main()
