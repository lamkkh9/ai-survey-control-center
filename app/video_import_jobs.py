"""Bounded import jobs; secrets never appear in job snapshots."""
from concurrent.futures import ThreadPoolExecutor
import threading
import time
import uuid
from fastapi import HTTPException

class ImportJobs:
    def __init__(self):
        self.lock = threading.RLock()
        self.pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix='video-import')
        self.slots = threading.BoundedSemaphore(8)
        self.jobs = {}
    def snapshot(self, ident):
        with self.lock:
            if ident not in self.jobs:
                raise HTTPException(404, 'Không tìm thấy lần nhập; backend có thể đã khởi động lại. Kiểm tra danh sách trước khi nhập lại.')
            return dict(self.jobs[ident])
    def submit(self, request, worker, session_factory):
        if not self.slots.acquire(blocking=False):
            raise HTTPException(429, 'Hàng đợi nhập video đang đầy, thử lại sau')
        ident = uuid.uuid4().hex
        with self.lock:
            for key in list(self.jobs):
                if self.jobs[key]['status'] in ('SUCCEEDED','FAILED') and (len(self.jobs) >= 100 or self.jobs[key]['created_at'] < time.time()-3600):
                    del self.jobs[key]
            self.jobs[ident] = {'id':ident,'status':'QUEUED','checked':0,'total':len(request.videos_data),'duplicates':0,'created_at':time.time()}
        def progress(checked, total, duplicates):
            with self.lock:
                self.jobs[ident].update(checked=checked,total=total,duplicates=duplicates)
        def run():
            try:
                with self.lock:self.jobs[ident]['status']='RUNNING'
                with session_factory() as db:
                    result = worker(request, db, progress)
                with self.lock:self.jobs[ident].update(status='SUCCEEDED',result=result)
            except Exception as error:
                message = error.detail if isinstance(error,HTTPException) else 'Nhập thất bại; kiểm tra danh sách video trước khi thử lại.'
                with self.lock:self.jobs[ident].update(status='FAILED',error=message)
            finally:
                request.proxy_url = None
                self.slots.release()
        try:self.pool.submit(run)
        except Exception:
            self.slots.release()
            with self.lock:del self.jobs[ident]
            raise
        return self.snapshot(ident)

jobs = ImportJobs()
