import unittest
from unittest.mock import Mock, patch

import requests
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Video, ViewLog
from app.routers import videos
from app.tiktok_metadata import fetch_tiktok_metadata, TikTokMetadata, VideoLookupError


class MetadataTests(unittest.TestCase):
    def setUp(self):
        self.proxy = patch('app.provider_http.next_proxy', return_value=None)
        self.proxy.start(); self.addCleanup(self.proxy.stop)
        self.rate = patch('app.provider_http.gate.call', side_effect=lambda request: request())
        self.rate.start(); self.addCleanup(self.rate.stop)
    def lookup(self, payload, url='https://www.tiktok.com/@demo/video/123?share=1'):
        response = Mock()
        response.json.return_value = payload
        with patch('app.tiktok_metadata.requests.get', return_value=response):
            return fetch_tiktok_metadata(url)

    def test_actual_views_and_query_free_id(self):
        self.assertEqual(self.lookup({'code': 0, 'data': {'id': '123', 'play_count': '456'}}), TikTokMetadata('123', 456))
        self.assertEqual(self.lookup({'code': 0, 'data': {'play_count': 0}}).current_views, 0)

    def test_short_link_resolves_real_numeric_id(self):
        result = self.lookup({'code': 0, 'data': {'id': '456', 'play_count': 12}}, 'https://vt.tiktok.com/AbCd/')
        self.assertEqual(result, TikTokMetadata('456', 12))

    def test_invalid_or_missing_count_never_becomes_zero(self):
        for payload in [None, [], {'code': -1}, {'code': 0, 'data': None},
                        *[{'code': 0, 'data': {'play_count': v}} for v in [None, True, -1, 1.5]],
                        {'code': 0, 'data': {'id': '999', 'play_count': 10}}]:
            with self.subTest(payload=payload), self.assertRaises(VideoLookupError):
                self.lookup(payload)

    def test_timeout_is_lookup_failure(self):
        with patch('app.tiktok_metadata.requests.get', side_effect=requests.Timeout), self.assertRaises(VideoLookupError):
            fetch_tiktok_metadata('https://www.tiktok.com/@demo/video/123')


class VideoImportTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine('sqlite://', connect_args={'check_same_thread': False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.session = sessionmaker(bind=self.engine)()

    def tearDown(self):
        self.session.close()
        self.engine.dispose()

    def post(self, lines):
        return videos.batch_import_videos(videos.VideoBatchImportRequest(videos_data=lines), self.session)

    def test_import_persists_fetched_count_and_baseline(self):
        with patch.object(videos, 'fetch_tiktok_metadata', return_value=TikTokMetadata('123', 321)):
            result = self.post(['https://www.tiktok.com/@demo/video/123|1000'])
        self.assertEqual(result['count'], 1)
        video = self.session.query(Video).one()
        self.assertEqual((video.current_views, video.status), (321, 'PROCESSING'))
        self.assertEqual((video.initial_views, video.requested_views, video.target_views), (321, 1000, 1321))
        self.assertEqual(self.session.query(ViewLog).one().views, 321)
        self.assertEqual(videos.get_all_videos(self.session)[0]['current_views'], 321)

    def test_existing_views_do_not_complete_new_order_and_true_zero_is_valid(self):
        with patch.object(videos, 'fetch_tiktok_metadata', side_effect=[TikTokMetadata('123', 1200), TikTokMetadata('456', 0)]):
            result = self.post(['https://www.tiktok.com/@demo/video/123|1000', 'https://vt.tiktok.com/example/|1000'])
        self.assertEqual(result['count'], 2)
        rows = self.session.query(Video).order_by(Video.id).all()
        self.assertEqual((rows[0].status, rows[0].target_views), ('PROCESSING', 2200))
        self.assertIsNone(rows[0].completed_at)
        self.assertEqual((rows[1].video_id, rows[1].current_views, rows[1].status), ('456', 0, 'PROCESSING'))

    def test_completion_uses_fixed_initial_plus_requested(self):
        with patch.object(videos, 'fetch_tiktok_metadata', return_value=TikTokMetadata('123', 151)):
            self.post(['https://www.tiktok.com/@demo/video/123|10000'])
        for count, status in [(10000, 'PROCESSING'), (10150, 'PROCESSING'), (10151, 'COMPLETED'), (10200, 'COMPLETED')]:
            result = videos.update_video_views(videos.UpdateVideoViewsRequest(video_id='123', current_views=count), self.session)
            self.assertEqual(result['video_status'], status)
            self.assertEqual((result['initial_views'], result['requested_views'], result['target_views']), (151, 10000, 10151))

    def test_failed_second_lookup_leaves_no_partial_import(self):
        with patch.object(videos, 'fetch_tiktok_metadata', side_effect=[TikTokMetadata('123', 12), VideoLookupError('Không lấy được view')]):
            with self.assertRaises(HTTPException) as caught:
                self.post(['https://www.tiktok.com/@demo/video/123|1000', 'https://www.tiktok.com/@demo/video/456|1000'])
        self.assertEqual(caught.exception.status_code, 502)
        self.assertIn('Dòng 2', caught.exception.detail)
        self.assertEqual(self.session.query(Video).count(), 0)
        self.assertEqual(self.session.query(ViewLog).count(), 0)

    def test_reject_non_tiktok_link_before_network(self):
        with patch.object(videos, 'fetch_tiktok_metadata') as lookup:
            with self.assertRaises(ValidationError):
                self.post(['https://example.com/video/123|1000'])
        lookup.assert_not_called()

    def test_duplicate_ids_query_urls_and_existing_rows_are_skipped_before_lookup(self):
        with patch.object(videos,'fetch_tiktok_metadata',return_value=TikTokMetadata('123', 10)) as lookup:
            result=self.post(['https://www.tiktok.com/@a/video/123?share=1|100','https://www.tiktok.com/@b/video/123?share=2|900'])
            self.assertEqual(result['count'],1);self.assertEqual(result['skipped_duplicates'],1);self.assertEqual(lookup.call_count,1)
        with patch.object(videos,'fetch_tiktok_metadata') as lookup:
            result=self.post(['https://www.tiktok.com/@a/video/123|100'])
            self.assertEqual(result['count'],0);self.assertEqual(result['skipped_duplicates'],1);lookup.assert_not_called()
        self.assertEqual(self.session.query(Video).one().requested_views,100)

    def test_short_link_and_full_link_share_real_identity_and_proxy_is_not_returned(self):
        request=videos.VideoBatchImportRequest(videos_data=['https://vt.tiktok.com/test/|100','https://www.tiktok.com/@a/video/123|200'],proxy_url='http://demo:secret@proxy.test:8080')
        with patch.object(videos,'fetch_tiktok_metadata',return_value=TikTokMetadata('123',50)) as lookup:
            result=videos.batch_import_videos(request,self.session)
        self.assertEqual(result['count'],1);self.assertEqual(result['skipped_duplicates'],1)
        self.assertEqual(lookup.call_args.kwargs['proxy_url'],'http://demo:secret@proxy.test:8080')
        self.assertNotIn('secret',str(result))


if __name__ == '__main__':
    unittest.main()
