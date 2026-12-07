import contextlib
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import requests
from bilifav import server
from bilifav.api import BiliClient, BiliError
from bilifav.sorter import build_move_ops
from selftest import FakeLiveClient, simulate_server


class Client(FakeLiveClient):
    def __init__(self, keys, mode='normal'):
        super().__init__([{'id': int(k), 'type': 2} for k in keys])
        self.mode = mode
        self.read_count = 0
        self.calls = 0
    def my_account(self, **kwargs): return {'is_login': True, 'mid': 1}
    def fav_folder_info(self, media_id): return {'id': media_id, 'mid': 1, 'title': 'test'}
    def faster(self, *args, **kwargs): return contextlib.nullcontext()
    def no_write_retries(self): return contextlib.nullcontext()
    def fav_resource_all(self, *args, **kwargs):
        self.read_count += 1
        return super().fav_resource_all(*args, **kwargs)
    def fav_resource_sort(self, media_id, sort):
        self.calls += 1
        if self.mode == 'ignored': return None
        if self.mode == 'timeout':
            super().fav_resource_sort(media_id, sort)
            raise BiliError(-1, 'timeout')
        return super().fav_resource_sort(media_id, sort)


class Hub:
    def log(self, *args, **kwargs): pass
    def update_extra(self, **kwargs): pass
    def attach(self, applier): self.applier = applier
    def emit(self, event): pass
    def start(self, kind, label, work):
        self.result = work(self)
        return True, 'started'


class Checks(unittest.TestCase):
    def run_sort(self, client, original, target, **more):
        hub = Hub()
        with tempfile.TemporaryDirectory() as temp, patch.object(server, 'draft_dir', return_value=Path(temp)), \
             patch.object(server, 'require_login', return_value=None), patch.object(server.CTX, 'client', client), \
             patch.object(server, 'HUB', hub), patch.object(server, 'clear_folder_cache'), \
             patch.object(server, 'record_commit'), patch.object(server, 'session_log'), \
             patch('threading.Event.wait', return_value=False):
            response = server.api_sort_apply({'media_id': 10, 'original': original, 'target': target, **more}, {})
        return response, getattr(hub, 'result', None)
    def test_stale_baseline_never_writes_for_online_or_cached(self):
        for cached in (False, True):
            client = Client([1, 3, 2]); _, result = self.run_sort(client, ['1:2','2:2','3:2'], ['2:2','1:2','3:2'], baseline_cached=cached)
            self.assertEqual(result['reason'], 'stale'); self.assertEqual(client.calls, 0)
    def test_confirmed_and_ignored_write(self):
        for mode, ok in [('normal', True), ('ignored', False)]:
            client = Client([1,2,3], mode); _, result = self.run_sort(client, ['1:2','2:2','3:2'], ['2:2','1:2','3:2'])
            self.assertEqual(result['ok'], ok); self.assertEqual(client.calls, 1)
            if not ok: self.assertEqual(result['reason'], 'unverified')
    def test_timeout_does_not_send_another_batch(self):
        client = Client(list(range(1,52)), 'timeout'); original = [f'{i}:2' for i in range(1,52)]
        _, result = self.run_sort(client, original, list(reversed(original)), batch_size=20)
        self.assertFalse(result['ok']); self.assertEqual(client.calls, 1)

    def test_new_items_at_front_do_not_move_unaffected_items(self):
        existing = [f'{i}:2' for i in range(1, 119)]
        added = ['119:2', '120:2', '121:2']
        target = existing[:48] + added[:1] + existing[48:84] + added[1:2] + existing[84:] + added[2:]
        online = added + existing
        ops = build_move_ops(online, target)
        self.assertEqual([key for _, key in ops], added)
        self.assertEqual(simulate_server(online, ops), target)

    def test_intermediate_mismatch_prevents_later_batches(self):
        original = [f'{i}:2' for i in range(1, 52)]
        client = Client(range(1, 52), 'ignored')
        _, result = self.run_sort(client, original, list(reversed(original)), batch_size=200)
        self.assertEqual(result['reason'], 'unverified')
        self.assertEqual(result['ops'], 20)
        self.assertEqual(client.calls, 1)

    def test_verified_batches_reach_exact_target(self):
        original = [f'{i}:2' for i in range(1, 52)]
        target = original[::-1]
        client = Client(range(1, 52))
        _, result = self.run_sort(client, original, target, batch_size=200)
        self.assertTrue(result['ok'])
        self.assertEqual(client.calls, 3)
        self.assertEqual([f"{item['id']}:2" for item in client.folder_items], target)
    def test_delayed_readback_is_checked_again_without_writing_again(self):
        client = Client([1,2,3]); original = ['1:2','2:2','3:2']; target = ['2:2','1:2','3:2']
        fetch = client.fav_resource_all
        def lag(*args, **kwargs):
            if client.calls and client.read_count == 1:
                client.read_count += 1
                return [{'id':i,'type':2} for i in (1,2,3)]
            return fetch(*args, **kwargs)
        client.fav_resource_all = lag
        _, result = self.run_sort(client, original, target)
        self.assertTrue(result['ok']); self.assertEqual(client.calls, 1); self.assertEqual(client.read_count, 4)
    def test_post_add_missing_stops_before_reordering(self):
        client = Client([1,2]); original = ['1:2','2:2']; target = ['3:2','2:2','1:2']
        client.fav_deal = lambda *args, **kwargs: None
        _, result = self.run_sort(client, original, target, additions=[{'key':'3:2','avid':3,'type':2}])
        self.assertEqual(result['reason'], 'uncertain'); self.assertEqual(client.calls, 0)
    def test_invalid_target_never_writes(self):
        client = Client([1,2]); response, result = self.run_sort(client, ['1:2','2:2'], ['1:2','1:2'])
        self.assertFalse(response['ok']); self.assertEqual(client.calls, 0)
    def test_conflicting_draft_archived_byte_for_byte(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(server, 'draft_dir', return_value=Path(folder)):
            original = Path(folder)/'fav10.json'; original.write_bytes(b'{"test":true}')
            result = server.api_draft_archive({'media_id':10}, {})
            self.assertTrue(result['ok']); self.assertEqual(Path(result['path']).read_bytes(), original.read_bytes())
    def test_uncertain_submission_remains_blocked_after_restart_until_user_confirms(self):
        client = Client([1,2,3], 'timeout'); hub = Hub()
        body = {'media_id':10, 'original':['1:2','2:2','3:2'], 'target':['2:2','1:2','3:2']}
        with tempfile.TemporaryDirectory() as folder, patch.object(server, 'draft_dir', return_value=Path(folder)), \
             patch.object(server, 'require_login', return_value=None), patch.object(server.CTX, 'client', client), \
             patch.object(server, 'HUB', hub), patch.object(server, 'clear_folder_cache'), \
             patch.object(server, 'session_log'), patch.object(server, '_my_folder_or_error', return_value=({},None)):
            server.api_sort_apply(body,{})
            self.assertFalse(hub.result['ok']); self.assertTrue(server._sort_pending_path(10).exists())
            again = server.api_sort_apply(body,{})
            self.assertEqual(again['reason'],'pending_review'); self.assertEqual(client.calls,1)
            self.assertFalse(server.api_sort_resolve({'media_id':10}, {})['ok'])
            hub.snapshot = lambda since: {'busy': False}
            self.assertTrue(server.api_sort_resolve({'media_id':10,'confirmed':True}, {})['ok'])
            self.assertFalse(server._sort_pending_path(10).exists())
    def test_write_retry_scope_preserves_other_requests(self):
        client = BiliClient(); client._throttle = lambda: None; client._backoff = lambda *a: None
        with patch.object(client.s, 'request', side_effect=requests.Timeout('offline')) as send:
            with client.no_write_retries():
                with self.assertRaises(BiliError): client._request('POST','https://example.invalid')
            self.assertEqual(send.call_count, 1)
            with self.assertRaises(BiliError): client._request('GET','https://example.invalid',retries=1)
            self.assertEqual(send.call_count, 3)

if __name__ == '__main__': unittest.main()
