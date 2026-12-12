"""Repair the user's existing graph without copying its credentials into Git.

Reads/writes the selected server document only with an optimistic version token.
The exact original and repaired graphs stay in ignored .local-backups/.
"""
import copy
import json
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.scenario_contract import validate_execution, PORTS

def repair(original):
    d = copy.deepcopy(original)
    nodes, edges = d['nodes'], d['edges']
    by = {n['id']: n for n in nodes}
    if 'repair-video-open' in by:
        raise ValueError('Graph already repaired; refusing to overwrite newer edits')
    defaults = {n['type']: n.get('config', {}) for n in json.loads((ROOT/'tests/fixtures/all-card-configs.json').read_text(encoding='utf-8'))['nodes']}
    suffix = {n['id'].split('-')[-1]: n['id'] for n in nodes}
    def key(id): return suffix.get(id, id)
    def cfg(id): return by[key(id)]['config']
    def title(id, text): by[key(id)]['title'] = text
    def wire(a,b,p='TRUE'):
        a,b=key(a),key(b)
        edges[:] = [e for e in edges if not (e['from']==a and e.get('fromPort','TRUE')==p)]
        edges.append({'id':f'repair-edge-{a}-{p}-{b}','from':a,'fromPort':p,'to':b})
    base_x = max(n.get('x') or 0 for n in nodes)+450
    added = 0
    def add(id,t,name,**config):
        nonlocal added
        c=copy.deepcopy(defaults.get(t,{})); c.update(config)
        c['waitBefore']={'min':'300','max':'300','random':False}
        c['waitAfter']={'min':'500','max':'500','random':False}
        n={'id':id,'type':t,'title':name,'x':base_x+(added%4)*330,'y':100+(added//4)*190,'config':c}
        added+=1; nodes.append(n); by[id]=n
        return n
    def condition(id,name,left,op,right):
        return add(id,'IF_COMPARE',name,conditions=[{'left':left,'op':op,'right':right}],joinOp='AND')
    def counter(id,name,var,value): return add(id,'COUNTER',name,targetVar=var,op='=',value=value)
    def exists(id,name,text,attr='text'):
        return add(id,'ELEMENT_EXISTS',name,locator={'kind':'xpath','value':f'//*[@{attr}="{text}"]'},timeoutMs='5000')
    def ret(id,name): return add(id,'RETURN',name)
    def log(id,name,text): return add(id,'LOG',name,text=text)
    def convert(id,t,name,**config):
        n=by[key(id)]; old=n.get('config',{})
        n['type']=t; n['title']=name; n['config']=copy.deepcopy(defaults.get(t,{}))
        n['config'].update(config)
        for k in ['waitBefore','waitAfter']:
            n['config'][k]=old.get(k,{'min':'300','max':'300','random':False})

    # Main recovery exits to the next app; no implicit success on an unknown page.
    log('repair-skip-app','Bỏ app khi không đủ điều kiện','Bỏ qua app {{APP_PACKAGE}}: không xác nhận được giao diện/tài khoản. Xem các bước trước.')
    wire('repair-skip-app','km3wa')
    cfg('bya8o')['value']='Unknown'; title('bya8o','Khởi tạo login_status = Unknown')
    wire('8aloa','bya8o','FALSE')  # App may already be on the login screen.
    counter('repair-login-check-init','Xóa trạng thái login cũ','login_status','Unknown')
    exists('repair-login-title','Ưu tiên trang đăng nhập','Đăng nhập vào TikTok')
    wire('b3nbw','repair-login-check-init'); wire('repair-login-check-init','repair-login-title')
    wire('repair-login-title','5kvy0'); wire('repair-login-title','7atng','FALSE')
    wire('7atng','dzvug','FALSE'); wire('dzvug','mg99g','FALSE')
    # Detect an owned profile rather than an arbitrary follower label.
    cfg('mg99g')['locator']={'kind':'xpath','value':'//*[@content-desc="Menu hồ sơ"]'}
    title('mg99g','Xác nhận hồ sơ có Menu hồ sơ')
    exists('repair-login-link','Tìm nút chuyển sang đăng nhập','Bạn đã có tài khoản? Đăng nhập')
    exists('repair-profile-login-button','Tìm nút Đăng nhập ở hồ sơ','Đăng nhập')
    add('repair-profile-login-tap','TAP','Bấm Đăng nhập ở hồ sơ',target='element',locator={'kind':'xpath','value':'//*[@text="Đăng nhập"]'},tapKind='single')
    wire('dzvug','repair-login-link'); wire('repair-login-link','4n4m3')
    wire('repair-login-link','repair-profile-login-button','FALSE')
    wire('repair-profile-login-button','repair-profile-login-tap'); wire('repair-profile-login-button','xhibh','FALSE')
    wire('repair-profile-login-tap','5kvy0'); wire('4n4m3','5kvy0')
    wire('klfsh','repair-skip-app','FALSE')

    # Account extraction always refreshes credentials/2FA for this exact index.
    c=cfg('x0swz'); c['missingPath']='empty'
    c['extract']=[{'path':f'[{{{{acc_so}}}}].{field}','targetVar':var} for field,var in [('username','username'),('password','password'),('twoFa','twoFa'),('two_fa','two_fa'),('status','ACCOUNT_STATUS')]]
    title('x0swz','Lấy username/password/2FA/trạng thái đúng tài khoản')
    wire('nwm75','repair-password-present'); wire('nwm75','repair-skip-app','FALSE')
    condition('repair-password-present','Password khác rỗng','{{password}}','!=','')
    wire('repair-password-present','repair-account-live'); wire('repair-password-present','scszq','FALSE')
    add('repair-account-live','IF_COMPARE','Chỉ tài khoản LIVE hoặc trạng thái trống',conditions=[{'left':'{{ACCOUNT_STATUS}}','op':'==','right':'LIVE'},{'left':'{{ACCOUNT_STATUS}}','op':'==','right':''}],joinOp='OR')
    wire('repair-account-live','civaz'); wire('repair-account-live','scszq','FALSE')
    counter('repair-login-init','Khởi tạo kết quả đăng nhập','LOGIN_RESULT','False')
    wire('q3jmo','repair-login-init'); wire('repair-login-init','hhhqd')
    counter('repair-login-failed','Đăng nhập chưa thành công','LOGIN_RESULT','False')
    ret('repair-login-return-failed','Trở về sau lỗi đăng nhập'); wire('repair-login-failed','repair-login-return-failed')
    condition('repair-login-result','Kiểm tra kết quả Login_acc','{{LOGIN_RESULT}}','==','True')
    wire('civaz','repair-login-result'); wire('repair-login-result','nnphy'); wire('repair-login-result','repair-skip-app','FALSE')
    wire('u3b6m','repair-login-failed'); wire('a3uis','repair-login-failed')
    exists('repair-login-rate-limit','Kiểm tra giới hạn truy cập','Bạn truy cập dịch vụ của chúng tôi quá thường xuyên.')
    wire('o7jxb','repair-login-rate-limit','FALSE'); wire('repair-login-rate-limit','repair-login-failed'); wire('repair-login-rate-limit','cyl2i','FALSE')
    condition('repair-2fa-present','Có secret 2FA cho tài khoản này?','{{twoFa}}','!=','')
    wire('cyl2i','repair-2fa-present'); wire('repair-2fa-present','g3fbh'); wire('repair-2fa-present','repair-login-failed','FALSE')
    cfg('g3fbh')['extract']=[{'path':'token','targetVar':'TWO_FA_CODE'}]
    cfg('g3fbh')['statusVar']='TWO_FA_HTTP_STATUS'
    cfg('e3tpv')['text']='{{TWO_FA_CODE}}'; cfg('e3tpv')['doClear']=True
    wire('g3fbh','repair-login-failed','THAT_BAI')
    # Both non-2FA and successful 2FA must verify the resulting profile.
    exists('repair-login-profile','Tìm nút Hồ sơ sau login','Hồ sơ','content-desc')
    add('repair-login-profile-tap','TAP','Mở hồ sơ xác minh đăng nhập',target='element',locator={'kind':'xpath','value':'//*[@content-desc="Hồ sơ"]'},tapKind='single')
    by['repair-login-profile-tap']['config']['waitAfter']={'min':'3000','max':'3000','random':False}
    add('repair-login-verify-call','CALL_SCENARIO','Xác minh login sau nhập liệu',targetType='subroutine',scenarioId='',subroutine='Kiem_tra_login',inheritVariables=True,passParams='')
    condition('repair-login-verify','Chỉ nhận login đã xác minh','{{login_status}}','==','True')
    counter('repair-login-succeeded','Đánh dấu login thành công','LOGIN_RESULT','True')
    convert('ar9qr','RETURN','Trở về sau login đã xác minh')
    wire('cyl2i','repair-login-profile','FALSE'); wire('g0a3z','repair-login-profile')
    wire('repair-login-profile','repair-login-profile-tap'); wire('repair-login-profile','repair-login-verify-call','FALSE')
    wire('repair-login-profile-tap','repair-login-verify-call'); wire('repair-login-verify-call','repair-login-verify')
    wire('repair-login-verify','repair-login-succeeded'); wire('repair-login-verify','repair-login-failed','FALSE'); wire('repair-login-succeeded','ar9qr')

    # Switch panel flags reset at each call; no guessed screen coordinate.
    counter('repair-switch-init','Khởi tạo switch_status = False','switch_status','False')
    counter('repair-switch-failed','Không mở được bảng chuyển tài khoản','switch_status','False')
    wire('itbqk','repair-switch-init'); wire('repair-switch-init','q2zma'); wire('repair-switch-failed','ku5xz')
    cfg('opgzw')['locator']={'kind':'xpath','value':'//*[@text="Chuyển đổi tài khoản"]'}
    title('opgzw','Cuộn tới mục Chuyển đổi tài khoản')
    convert('hybdv','LOG','Đã tìm thấy mục chuyển tài khoản',text='Đã tìm thấy mục Chuyển đổi tài khoản; bấm đúng phần tử.')
    cfg('3g5pb')['target']='element'; cfg('3g5pb')['locator']={'kind':'xpath','value':'//*[@text="Chuyển đổi tài khoản"]'}
    title('3g5pb','Bấm mục chuyển tài khoản theo phần tử')

    # Whitelist UI account names against the server assignment, incl @/# prefixes.
    add('repair-server-account-count','FILTER_LIST','Đếm tài khoản được server giao',source='{{accounts}}',mode='blacklist',excludeExact='',excludeContains='',minLength='0',cleanTrim=False,removeEmpty=True,unique=False,outputFormat='jsonArray',targetVar='SERVER_ACCOUNTS',countVar='SERVER_ACCOUNT_COUNT')
    counter('repair-whitelist-init','Khởi tạo danh sách username cho phép','SERVER_USERNAME_LINES','{{EMPTY_TEXT}}')
    add('repair-whitelist-loop','LOOP_FOR','Duyệt username server để lọc giao diện',count='{{SERVER_ACCOUNT_COUNT}}',indexVar='SERVER_ACCOUNT_INDEX',startAt='0')
    add('repair-whitelist-name','PARSE_JSON','Lấy username server',source='{{accounts}}',extract=[{'path':'[{{SERVER_ACCOUNT_INDEX}}].username','targetVar':'SERVER_USERNAME'}],missingPath='empty',sampleJson='')
    condition('repair-whitelist-name-check','Bỏ username rỗng','{{SERVER_USERNAME}}','!=','')
    add('repair-whitelist-append','COUNTER','Thêm username và tiền tố @/#',targetVar='SERVER_USERNAME_LINES',op='+',value='{{SERVER_USERNAME}}\n@{{SERVER_USERNAME}}\n#{{SERVER_USERNAME}}\n')
    add('repair-whitelist-ui','FILTER_LIST','Chỉ giữ tài khoản server giao',source='{{user_name_logged}}',mode='whitelist',excludeExact='{{SERVER_USERNAME_LINES}}',excludeContains='',minLength='1',cleanTrim=True,removeEmpty=True,unique=True,outputFormat='jsonArray',targetVar='user_name_logged',countVar='user_name_logged_number')
    wire('sksxj','repair-server-account-count'); wire('repair-server-account-count','repair-whitelist-init'); wire('repair-whitelist-init','repair-whitelist-loop')
    wire('repair-whitelist-loop','repair-whitelist-name','LAP'); wire('repair-whitelist-loop','repair-whitelist-ui','XONG')
    wire('repair-whitelist-name','repair-whitelist-name-check'); wire('repair-whitelist-name-check','repair-whitelist-append'); wire('repair-whitelist-name-check','repair-whitelist-loop','FALSE')
    wire('repair-whitelist-append','repair-whitelist-loop'); wire('repair-whitelist-ui','5dy75')
    wire('6yjzw','km3wa','XONG')

    # Fetch and actually open/watch/back each video. Return, never END the caller.
    cfg('4lqce')['url']='{{server_ip}}/api/v1/video/uncompleted'
    cfg('4lqce')['statusVar']='VIDEO_HTTP_STATUS'; cfg('4lqce')['responseVar']='VIDEO_RESPONSE'
    title('4lqce','GET danh sách video chưa hoàn thành')
    convert('ulg8p','RETURN','Trở về sau phiên xem video')
    wire('0s7d0','ulg8p','FALSE'); cfg('lib4j')['maxLoops']='1'
    cfg('09ken')['extract']=[{'path':'[{{video_nomber}}].video_id','targetVar':'video_id'},{'path':'[{{video_nomber}}].url','targetVar':'VIDEO_URL'}]
    cfg('09ken')['missingPath']='empty'
    condition('repair-video-id','Có ID video để mở deeplink?','{{video_id}}','!=','')
    add('repair-video-open','LAUNCH_APP','Mở deeplink video trên app đang chọn',launchMode='deeplink',package='{{APP_PACKAGE}}',activity='',deeplink='tiktok://aweme/detail/{{video_id}}')
    condition('repair-video-url-check','URL video dự phòng khác rỗng','{{VIDEO_URL}}','!=','')
    add('repair-video-url','LAUNCH_APP','Mở URL video dự phòng',launchMode='deeplink',package='{{APP_PACKAGE}}',activity='',deeplink='{{VIDEO_URL}}')
    for id in ['repair-video-open','repair-video-url']:
        by[id]['config']['waitBefore']={'min':'{{OPEN_LINK_DELAY_MS}}','max':'{{OPEN_LINK_DELAY_MS}}','random':False}
        by[id]['config']['waitAfter']={'min':'{{VIDEO_LOAD_DELAY_MS}}','max':'{{VIDEO_LOAD_DELAY_MS}}','random':False}
    log('repair-video-watch','Chờ xem video','Đã mở video {{video_id}} cho {{user_name_logging}} trên {{APP_PACKAGE}}; bắt đầu chờ xem.')
    by['repair-video-watch']['config']['waitAfter']={'min':'{{WATCH_TIME_MIN_MS}}','max':'{{WATCH_TIME_MAX_MS}}','random':True}
    add('repair-video-back','KEY_BACK','Quay lại sau video')
    log('repair-video-skip','Bỏ video không mở được','Không mở được video {{video_id}}; chuyển video kế tiếp.')
    log('repair-video-api-failed','Không lấy được video','API video lỗi, HTTP {{VIDEO_HTTP_STATUS}}; trở về phiên tài khoản.')
    wire('4lqce','repair-video-api-failed','THAT_BAI'); wire('4lqce','repair-video-api-failed','ERROR'); wire('repair-video-api-failed','ulg8p')
    wire('09ken','repair-video-id'); wire('repair-video-id','repair-video-open'); wire('repair-video-id','repair-video-url-check','FALSE')
    wire('repair-video-open','repair-video-url-check','ERROR'); wire('repair-video-url-check','repair-video-url'); wire('repair-video-url-check','repair-video-skip','FALSE')
    wire('repair-video-open','repair-video-watch'); wire('repair-video-url','repair-video-watch'); wire('repair-video-url','repair-video-skip','ERROR')
    wire('repair-video-watch','repair-video-back'); wire('repair-video-back','hlig0'); wire('repair-video-skip','hlig0')

    # Assign every function its own recovery path, and complete main-loop branches.
    recovery={'Kiem_tra_login':key('xhibh'),'Login_acc':'repair-login-failed','OPEN_TAB_SWITCH':'repair-switch-failed','KIEM_TRA_POPUP':key('d5xzy'),'run_view':key('ulg8p')}
    owner={}
    for sub in [n for n in nodes if n['type']=='SUB_START']:
        todo=[sub['id']]; region=set()
        while todo:
            i=todo.pop()
            if i in region: continue
            region.add(i); n=by[i]
            if n['type'] not in {'RETURN','END'}:
                todo.extend(e['to'] for e in edges if e['from']==i)
        for i in region: owner[i]=sub['config']['name']
    for n in list(nodes):
        if n['type'] in {'START','SUB_START','RETURN','END'}: continue
        target=recovery.get(owner.get(n['id']), 'repair-skip-app')
        ports={e['fromPort'] for e in edges if e['from']==n['id']}
        for port in PORTS.get(n['type'],{'TRUE','ERROR'})-ports:
            # Also wire HTTP failures explicitly; no silent terminal card.
            wire(n['id'],target,port)
    add('repair-fatal-end','END','Dừng nếu không ghi được nhánh phục hồi')
    wire('repair-skip-app','repair-fatal-end','ERROR')
    existing={v['name'] for v in d.get('variables',[])}
    for name,value in {'EMPTY_TEXT':'','OPEN_LINK_DELAY_MS':'2000','VIDEO_LOAD_DELAY_MS':'5000','WATCH_TIME_MIN_MS':'15000','WATCH_TIME_MAX_MS':'30000'}.items():
        if name not in existing: d['variables'].append({'name':name,'type':'Static','value':value})
    for n in nodes:
        c=n.get('config',{})
        names=[c.get(k) for k in ['targetVar','countVar','indexVar','responseVar','statusVar']]
        names += [row.get('targetVar') for row in c.get('extract',[])]
        for name in names:
            if name and name not in existing:
                d['variables'].append({'name':name,'type':'Runtime','value':''}); existing.add(name)
    # Do not retain real accounts pasted into sampleJson in this repaired version.
    for n in nodes:
        if 'sampleJson' in n.get('config',{}): n['config']['sampleJson']=''
    validate_execution(d)
    return d

def main():
    origin=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:9999'
    current=json.load(urllib.request.urlopen(origin+'/api/v1/scenario/get/4',timeout=15))
    original=current['document']
    root=ROOT/'.local-backups'; root.mkdir(exist_ok=True)
    version_file=root/'auto_tiktok-repair-version.json'
    if '--save' in sys.argv:
        version=json.loads(version_file.read_text(encoding='utf-8'))
        if current['updated_at'] != version['expectedUpdatedAt']:
            raise ValueError('Server document changed since preparation; refusing to overwrite edits')
        fixed=json.loads((root/'auto_tiktok-repaired.json').read_text(encoding='utf-8'))
        validate_execution(fixed)
        fixed['expectedUpdatedAt']=version['expectedUpdatedAt']
        req=urllib.request.Request(origin+'/api/v1/scenario/update/4',data=json.dumps(fixed).encode(),headers={'Content-Type':'application/json'},method='PUT')
        result=json.load(urllib.request.urlopen(req,timeout=15))
        print('Saved tested repaired scenario',result['id'])
        return
    fixed=repair(original)
    stamp=datetime.now().strftime('%Y%m%d-%H%M%S')
    (root/f'auto_tiktok-before-{stamp}.json').write_text(json.dumps(original,ensure_ascii=False,indent=2),encoding='utf-8')
    (root/'auto_tiktok-repaired.json').write_text(json.dumps(fixed,ensure_ascii=False,indent=2),encoding='utf-8')
    version_file.write_text(json.dumps({'expectedUpdatedAt':current['updated_at']}),encoding='utf-8')
    print(f'Prepared {len(fixed["nodes"])} cards, {len(fixed["edges"])} wires; validation OK. Not saved yet.')

if __name__=='__main__': main()
