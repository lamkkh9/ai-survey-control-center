"""Authenticated device viewer + publishers for consented Android capture and ADB bridges."""
import asyncio
from typing import Literal
from urllib.parse import quote
from fastapi import APIRouter, Depends, Header, HTTPException, Request, Query
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.orm import Session as DBSession
from app.database import get_db
from app.models import Device
from app.security import verify_admin_key, verify_client_key
from app.monitoring import hub

router = APIRouter(prefix='/api/v1/monitor', tags=['Live device monitoring'])


def registered(device_id: str, db: DBSession = Depends(get_db)):
    if not db.query(Device.id).filter(Device.device_id == device_id).first():
        raise HTTPException(404, 'Thiết bị chưa được đăng ký')
    return device_id


class MonitorRequest(BaseModel):
    source: Literal['remote', 'adb'] = Field(description='remote: điện thoại tự chia sẻ sau khi đồng ý; adb: cầu nối USB/ADB trên máy tính.')


class MonitorEvent(BaseModel):
    message: str = Field(max_length=2000, description='Log đã che bí mật ở nguồn, không phải mã thực thi.')
    time: int | None = Field(default=None, description='Thời điểm sự kiện tại điện thoại, mili giây Unix.')
    seq: int | None = Field(default=None, description='Số thứ tự trong tiến trình Android; có thể bắt đầu lại sau khi app khởi động.')
    running: bool | None = Field(default=None, description='Kịch bản có đang chạy hay không.')
    serviceConnected: bool | None = Field(default=None, description='Dịch vụ Accessibility có đang kết nối thật hay không.')
    deviceId: str | None = Field(default=None, max_length=100, description='Mã Android của thiết bị phát; nếu có phải khớp đường dẫn.')
    truncated: bool = Field(default=False, description='Thông báo dài đã được rút gọn ở Android.')


class MonitorLogBatch(BaseModel):
    events: list[MonitorEvent] = Field(max_length=100, description='Tối đa 100 log mỗi lô, theo thứ tự phát sinh.')


@router.post('/{device_id}/watch', dependencies=[Depends(verify_admin_key)])
def watch(device_id: str = Depends(registered)):
    ticket = hub.watch(device_id)
    path = '/api/v1/monitor/' + quote(device_id, safe='')
    return {**hub.status(device_id), 'ticket': ticket, 'stream_url': path + '/stream?ticket=' + ticket}


@router.post('/{device_id}/request', dependencies=[Depends(verify_admin_key)])
def request_monitor(req: MonitorRequest, device_id: str = Depends(registered)):
    hub.request(device_id, req.source)
    return hub.status(device_id)


@router.get('/{device_id}/status', dependencies=[Depends(verify_admin_key)])
def status(device_id: str = Depends(registered)):
    return hub.status(device_id)


@router.get('/{device_id}/logs', dependencies=[Depends(verify_admin_key)])
def logs(after: int = Query(default=0, ge=0), device_id: str = Depends(registered)):
    entries = hub.get_logs(device_id, after)
    return {'events': entries, 'cursor': entries[-1]['cursor'] if entries else after}


@router.post('/{device_id}/stop', dependencies=[Depends(verify_admin_key)])
def stop(device_id: str = Depends(registered)):
    hub.stop(device_id)
    return hub.status(device_id)


@router.get('/{device_id}/control', dependencies=[Depends(verify_client_key)])
def control(response: Response, device_id: str = Depends(registered)):
    response.headers['Cache-Control'] = 'no-store'
    return hub.control(device_id)


@router.post('/{device_id}/bridge', dependencies=[Depends(verify_client_key)])
def open_bridge(device_id: str = Depends(registered)):
    return {'upload_token': hub.open_bridge(device_id)}


@router.post('/{device_id}/remote', dependencies=[Depends(verify_client_key)])
def open_remote(device_id: str = Depends(registered)):
    # Called only by the phone's explicit share action, before Android's consent dialog.
    return {'upload_token': hub.request(device_id, 'remote')}


@router.put('/{device_id}/frame')
async def frame(device_id: str, request: Request, x_monitor_token: str = Header(alias='X-Monitor-Token')):
    with hub.lock:
        hub.publisher(device_id, x_monitor_token)
    buffer = bytearray()
    async for chunk in request.stream():
        buffer.extend(chunk)
        if len(buffer) > 512 * 1024:
            raise HTTPException(413, 'Khung hình vượt 512 KB')
    if len(buffer) < 16 or not buffer.startswith(b'\xff\xd8') or not buffer.endswith(b'\xff\xd9'):
        raise HTTPException(422, 'Khung hình phải là JPEG')
    hub.put_frame(device_id, x_monitor_token, bytes(buffer))
    return {'ok': True}


@router.post('/{device_id}/events')
def events(device_id: str, req: MonitorLogBatch, x_monitor_token: str = Header(alias='X-Monitor-Token')):
    hub.put_logs(device_id, x_monitor_token, [event.model_dump(exclude_none=True) for event in req.events])
    return {'ok': True}


@router.post('/{device_id}/publisher-stop')
def publisher_stop(device_id: str, x_monitor_token: str = Header(alias='X-Monitor-Token')):
    with hub.lock:
        hub.publisher(device_id, x_monitor_token)
        hub.stop(device_id, 'Người phát đã dừng chia sẻ')
    return {'ok': True}


@router.get('/{device_id}/stream')
async def stream(device_id: str, ticket: str, request: Request):
    hub.verify_ticket(device_id, ticket)
    async def generate():
        last = -1
        while not await request.is_disconnected():
            try:
                hub.verify_ticket(device_id, ticket)
            except HTTPException:
                break
            image, number = hub.get_frame(device_id)
            if image and number != last:
                last = number
                yield b'--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ' + str(len(image)).encode() + b'\r\n\r\n' + image + b'\r\n'
            await asyncio.sleep(0.2)
    return StreamingResponse(generate(), media_type='multipart/x-mixed-replace; boundary=frame',
                             headers={'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Accel-Buffering': 'no'})


class InputMode(BaseModel):
    enabled: bool = Field(description='Bật điều khiển tay; Android 1.4 tạm dừng kịch bản ở điểm an toàn trước khi nhận lệnh, tắt để tiếp tục.')

class InputCommand(BaseModel):
    action: Literal['tap', 'swipe', 'text', 'back', 'home', 'recents'] = Field(description='Thao tác được phép, không nhận shell command.')
    x: float | None = Field(default=None, ge=0, le=1, description='Hoành độ chuẩn hóa trên hình.')
    y: float | None = Field(default=None, ge=0, le=1, description='Tung độ chuẩn hóa trên hình.')
    end_x: float | None = Field(default=None, ge=0, le=1, description='Hoành độ cuối vuốt.')
    end_y: float | None = Field(default=None, ge=0, le=1, description='Tung độ cuối vuốt.')
    duration: int = Field(default=350, ge=50, le=2000, description='Thời gian vuốt mili giây.')
    aspect: float | None = Field(default=None, gt=0, le=10, description='Tỷ lệ rộng/cao để phát hiện xoay màn hình.')
    text: str | None = Field(default=None, min_length=1, max_length=2000, description='Thay nội dung ô đang focus, không ghi log nội dung.')

    @model_validator(mode='after')
    def coordinates(self):
        if self.action in ('tap', 'swipe') and (self.x is None or self.y is None or self.aspect is None):
            raise ValueError('Thiếu tọa độ hoặc tỷ lệ màn hình')
        if self.action == 'swipe' and (self.end_x is None or self.end_y is None):
            raise ValueError('Thiếu điểm cuối vuốt')
        if self.action == 'text' and self.text is None:
            raise ValueError('Thiếu nội dung nhập')
        return self

class InputResult(BaseModel):
    id: str = Field(max_length=100, description='ID lệnh nhận một lần.')
    status: Literal['SUCCEEDED', 'FAILED'] = Field(description='Kết quả thao tác Accessibility.')
    message: str = Field(default='', max_length=200, description='Lỗi ngắn, không chứa nội dung nhập.')

@router.post('/{device_id}/input-mode', dependencies=[Depends(verify_admin_key)])
def input_mode(req: InputMode, device_id: str = Depends(registered)):
    hub.input_mode(device_id, req.enabled)
    return hub.status(device_id)

@router.post('/{device_id}/input', dependencies=[Depends(verify_admin_key)])
def send_input(req: InputCommand, device_id: str = Depends(registered)):
    return hub.enqueue_input(device_id, req.model_dump(exclude_none=True))

@router.get('/{device_id}/input-next')
def input_next(device_id: str, response: Response, x_monitor_token: str = Header(alias='X-Monitor-Token'), x_input_epoch: str = Header(alias='X-Input-Epoch')):
    response.headers['Cache-Control'] = 'no-store'
    return hub.next_input(device_id, x_monitor_token, x_input_epoch)

@router.post('/{device_id}/input-result')
def input_result(device_id: str, req: InputResult, x_monitor_token: str = Header(alias='X-Monitor-Token'), x_input_epoch: str = Header(alias='X-Input-Epoch')):
    hub.input_result(device_id, x_monitor_token, x_input_epoch, req.id, req.status, req.message)
    return {'ok': True}
