"""ZENOV production adapter. Only named application routes reach the two handlers."""
import base64,contextlib,contextvars,hashlib,hmac,importlib,io,json,mimetypes,os,re,secrets,sqlite3,sys,tempfile,threading,time,zipfile
from email.message import Message
from pathlib import Path
from types import SimpleNamespace
from http import HTTPStatus
from urllib.parse import parse_qs,urlsplit,unquote
import psycopg, certifi
from psycopg.rows import dict_row
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
ORIGIN='https://www.zenov.io'
HOST=urlsplit(ORIGIN).netloc
conn=contextvars.ContextVar('db')
init_lock=threading.Lock()
staff_lock=threading.Lock()
package=None
crypt=None

def connect():
    url=os.environ.get('DATABASE_URL') or os.environ.get('POSTGRES_URL') or os.environ.get('POSTGRES_URL_NON_POOLING')
    return psycopg.connect(url,connect_timeout=8,sslmode='verify-full',sslrootcert=certifi.where(),prepare_threshold=None,row_factory=dict_row)

def protect(b,context):
    nonce=os.urandom(12)
    return nonce+crypt.encrypt(nonce,b,context)
def reveal(b,context):
    return crypt.decrypt(b[:12],b[12:],context)

def load_release(db):
    global package,crypt
    with init_lock:
        if package:return package
        key=db.execute('SELECT release_key FROM installation WHERE id=1').fetchone()['release_key']
        crypt=AESGCM(hashlib.sha256(b'life/data/v1'+key).digest())
        # Only the exact build artifact pinned in this revision can be installed.
        raw=(Path(__file__).parent/'_release.bin').read_bytes()
        if hashlib.sha256(raw).hexdigest() != 'a7568d22c26199f17991a8f7b8b0e13c4214e33d5425c3aa1bc01d6fccffd8e0':raise RuntimeError('release mismatch')
        archive=AESGCM(key).decrypt(raw[:12],raw[12:],b'zenov-release-v1')
        load_release.scratch=tempfile.TemporaryDirectory(prefix='zenov-')
        home=Path(load_release.scratch.name)
        with zipfile.ZipFile(io.BytesIO(archive)) as z:z.extractall(home)
        for dest,source in json.loads((home/'_links.json').read_text()).items():
            (home/dest).parent.mkdir(parents=True,exist_ok=True)
            os.link(home/source,home/dest)
        sys.path.insert(0,str(home))
        importlib.import_module('zenov_format').decode=decode_member
        sys.dont_write_bytecode=True
        site=importlib.import_module('zenov_portal')
        site.customer_db=customer_db
        package=site
        return site

class CustomerData:
    def execute(self,q,args=()):
        if q=='BEGIN IMMEDIATE':self.write=True;return
        if 'SELECT m.*' in q and getattr(self,'write',False):q+=' FOR UPDATE OF m'
        if q.startswith('INSERT INTO members'):q+=' ON CONFLICT DO NOTHING'
        if 'SELECT * FROM members WHERE name=?' in q:q=q.replace('name=?','lower(name)=lower(?)')
        if q.startswith('UPDATE members SET enabled'):args=(int(args[0]),*args[1:])
        if q.startswith('UPDATE members SET nickname'):
            args=(args[0],base64.b64encode(protect(args[1].encode(),b'life:'+str(args[-1]).encode())).decode(),*args[2:])
        cur=conn.get().execute(q.replace('?','%s'),args)
        if q.startswith('INSERT INTO members') and not cur.rowcount:raise sqlite3.IntegrityError()
        return cur
    def commit(self):pass

@contextlib.contextmanager
def customer_db():
    yield CustomerData()

def decode_member(m):
    if m and m['body']!='{}':
        m['body']=reveal(base64.b64decode(m['body']),b'life:'+str(m['id']).encode()).decode()
    return m

class Bridge:
    def __init__(self,path,e,body):
        self.path=path
        self.command=e['REQUEST_METHOD']
        self.server=SimpleNamespace(public_origin=ORIGIN)
        self.headers=Message()
        for key,value in e.items():
            if key.startswith('HTTP_') and isinstance(value,str):self.headers[key[5:].replace('_','-')]=value
        self.headers['Content-Length']=str(len(body))
        self.headers['Content-Type']=e.get('CONTENT_TYPE','')
        self.rfile=io.BytesIO(body)
        self.wfile=io.BytesIO()
        self.status=500
        self.out={}
    def host_ok(self):return self.headers.get('Host')==HOST
    def origin_ok(self):return self.headers.get('Origin')==ORIGIN
    def send_response(self,status,*a):self.status=status
    def send_header(self,k,v):
        if k.lower()=='set-cookie':
            if 'Secure' not in v:v+='; Secure'
            if v.startswith('zenov_session='):v=v.replace('Path=/;', 'Path=/control;')
        if k=='Location' and isinstance(self,package.Staff):v='/control'+v
        self.out[k]=str(v)
    def end_headers(self):pass
    def result(self,start):
        body=self.wfile.getvalue()
        self.out['Cache-Control']='private, no-store'
        self.out['Content-Length']=str(len(body))
        start(str(self.status)+' '+HTTPStatus(self.status).phrase,list(self.out.items()))
        return [body]

def throttle(db,e,area,maximum):
    ip=e.get('HTTP_X_VERCEL_FORWARDED_FOR') or e.get('HTTP_X_FORWARDED_FOR') or e.get('REMOTE_ADDR') or 'unknown'
    key=hashlib.sha256((area+':'+ip.split(',')[0].strip()).encode()).hexdigest()
    now=int(time.time())
    db.execute('DELETE FROM throttle WHERE until_ts < %s',(now,))
    n=db.execute('INSERT INTO throttle VALUES(%s,1,%s) ON CONFLICT (id) DO UPDATE SET requests=throttle.requests+1 RETURNING requests',(key,now+600)).fetchone()['requests']
    return n<=maximum

# The owner application signs a short-lived operation with a Touch ID-protected
# P-256 key. This pin is the SHA-256 of the uncompressed PUBLIC point only.
from cryptography.exceptions import InvalidSignature,InvalidTag
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import hashes
OWNER_DEVICE_SHA256='cc1179930735e20c56877d047d6955fa3bcc457858ed4c2ef27a4fc87a9ade78'
OWNER_NAME='zenov_admin'
OWNER_ENDPOINTS=('/api/owner/challenge','/api/owner/enroll','/api/owner/confirm','/api/owner/reset')
NEED_SETUP='이 Mac에서 ZENOV 온라인 보안 앱을 열고 Microsoft Authenticator를 먼저 등록하세요.'
BAD_CODE='ZENOV 인증번호가 맞지 않거나 이미 사용되었습니다. 다음 6자리 번호로 시도하세요.'
TOO_MANY='시도 횟수를 초과했습니다. 10분 후 다시 시도하세요.'

def is_owner(user):
    return user['role']=='admin' and user['name'].lower()==OWNER_NAME

def factor(c,uid):
    c.execute("""CREATE TABLE IF NOT EXISTS owner_factor(
        uid INTEGER PRIMARY KEY, seed BLOB NOT NULL, ticket BLOB,
        deadline INTEGER NOT NULL, last_step INTEGER NOT NULL)""")
    return c.execute('SELECT * FROM owner_factor WHERE uid=?',(uid,)).fetchone()

def enrolled(row):
    return row is not None and row['ticket'] is None

def factor_time():
    return int(time.time())

def otp_step(row,code):
    if not isinstance(code,str) or not re.fullmatch('[0-9]{6}',code):return None
    seed=reveal(row['seed'],b'zenov:owner:totp:v1')
    step=factor_time()//30
    match=None
    for counter in (step-1,step,step+1):
        digest=hmac.digest(seed,counter.to_bytes(8,'big'),'sha1')
        start=digest[-1]&15
        digits=(int.from_bytes(digest[start:start+4],'big')&0x7fffffff)%1000000
        if hmac.compare_digest(code,f'{digits:06d}') and counter>row['last_step']:
            match=counter
    return match

def check_factor(db,c,h,row,code,action):
    # Only reached with a password, a valid setup ticket or a signed Mac request.
    # Independent limits keep a compromised web password from locking out the Mac.
    if not throttle(db,{},'owner-'+action,7):
        h.respond({'error':TOO_MANY},429)
        return False
    step=otp_step(row,code)
    if step is None:
        h.respond({'error':BAD_CODE},403)
        return False
    c.execute('UPDATE owner_factor SET last_step=? WHERE uid=?',(step,row['uid']))
    return True

def mac_challenge(h,values):
    action=values.get('action')
    if action not in ('enroll','reset'):raise ValueError()
    token=protect(str(factor_time()).encode(),b'zenov:device:v1:'+action.encode())
    h.respond({'challenge':base64.b64encode(token).decode()})

def device_proof(c,action,values):
    now=factor_time()
    try:
        challenge=values['challenge']
        token=base64.b64decode(challenge,validate=True)
        issued=int(reveal(token,b'zenov:device:v1:'+action.encode()))
        if not 0<=now-issued<120:return False
        public=base64.b64decode(values['publicKey'],validate=True)
        if not hmac.compare_digest(hashlib.sha256(public).hexdigest(),OWNER_DEVICE_SHA256):return False
        key=ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(),public)
        password=values['password'] if action=='reset' else ''
        code=values['code'] if action=='reset' else ''
        if not isinstance(password,str) or not isinstance(code,str):return False
        fields=('zenov.io/v1',OWNER_NAME,action,challenge,hashlib.sha256(password.encode()).hexdigest(),code)
        signature=base64.b64decode(values['signature'],validate=True)
        key.verify(signature,'|'.join(fields).encode(),ec.ECDSA(hashes.SHA256()))
    except (KeyError,TypeError,ValueError,InvalidTag,InvalidSignature):
        return False
    c.execute('CREATE TABLE IF NOT EXISTS used_mac_proof(id BLOB PRIMARY KEY,expires INTEGER NOT NULL)')
    c.execute('DELETE FROM used_mac_proof WHERE expires<=?',(now,))
    return c.execute('INSERT OR IGNORE INTO used_mac_proof VALUES(?,?)',(hashlib.sha256(token).digest(),issued+120)).rowcount==1

def rotate(p,c,user,new,event):
    c.execute('UPDATE users SET secret=? WHERE id=?',(p.legacy.hashpw(new),user['id']))
    c.execute('DELETE FROM sessions WHERE uid=?',(user['id'],))
    p.legacy.audit(c,user['name'],event)

def owner_action(p,db,h,action):
    v=p.payload(h,4096)
    with p.legacy.db() as c:
        user=c.execute("SELECT id,name,role,secret FROM users WHERE name=? AND role='admin'",(OWNER_NAME,)).fetchone()
        if not user:return h.respond({'error':'온라인 관리자를 찾을 수 없습니다.'},409)
        uid=user['id']
        row=factor(c,uid)
        now=factor_time()
        if action=='confirm':
            ticket=v.get('ticket')
            if (not row or enrolled(row) or row['deadline']<=now or not isinstance(ticket,str) or
                    not hmac.compare_digest(hashlib.sha256(ticket.encode()).digest(),row['ticket'])):
                return h.respond({'error':'등록 요청이 만료되었거나 이미 완료되었습니다. 등록 상태를 확인하세요.'},403)
            if not check_factor(db,c,h,row,v.get('code'),'confirm'):return
            c.execute('UPDATE owner_factor SET ticket=NULL,deadline=0 WHERE uid=?',(uid,))
            c.execute('DELETE FROM sessions WHERE uid=?',(uid,))
            p.legacy.audit(c,OWNER_NAME,'Microsoft Authenticator 등록 완료')
            return h.respond({'ok':True})
        if action not in ('enroll','reset') or not device_proof(c,action,v):
            return h.respond({'error':'등록된 Mac의 Touch ID로 다시 인증하세요.'},403)
        if action=='enroll':
            if enrolled(row):
                return h.respond({'error':'이미 등록되어 있습니다. ZENOV 인증번호를 사용하세요.'},409)
            secret=secrets.token_bytes(20)
            ticket=secrets.token_urlsafe(32)
            encrypted=protect(secret,b'zenov:owner:totp:v1')
            c.execute('INSERT OR REPLACE INTO owner_factor VALUES(?,?,?,?,?)',
                      (uid,encrypted,hashlib.sha256(ticket.encode()).digest(),now+600,-1))
            return h.respond({'secret':base64.b32encode(secret).decode(),'ticket':ticket})
        if not enrolled(row):return h.respond({'error':NEED_SETUP},409)
        new=v['password']
        if not 12<=len(new)<=128 or not new.strip() or p.legacy.checkpw(new,user['secret']):
            return h.respond({'error':'현재와 다른 비밀번호를 12~128자로 입력하세요.'},400)
        if not check_factor(db,c,h,row,v.get('code'),'reset'):return
        rotate(p,c,user,new,'Touch ID 및 인증 앱으로 온라인 비밀번호 재설정')
        return h.respond({'ok':True})


# Requests are kept in the encrypted staff database, separate from login identities.
# A public request can never assign a role or create a session.
# Preserve the proposal the visitor saw, including its version and role-specific copy.
INQUIRY='/api/partnership'
INBOX='/api/partnerships'
MY_PROJECT='/api/my-project'

def proposal_snapshot(p,v,partner):
    raw=(p.ROOT/'proposal_catalog.json').read_bytes()
    edition=hashlib.sha256(raw).hexdigest()[:16]
    slug=v.get('proposal')
    if not isinstance(slug,str) or v.get('edition')!=edition:return None
    candidate=json.loads(raw).get(slug)
    if not candidate:return None
    record={k:candidate[k] for k in ('area','site','title','intro','plan','schedule','unit')}
    record.update({k:candidate[k][int(partner)] for k in ('who','task','output','first','todo')})
    record.update(edition=edition,slug=slug)
    return json.dumps(record,ensure_ascii=False,separators=(',',':'))

def project_tables(c):
    c.execute("""CREATE TABLE IF NOT EXISTS staff_proposals(
        request_id TEXT PRIMARY KEY,uid INTEGER UNIQUE,brief TEXT NOT NULL,submitted INTEGER NOT NULL)""")
    c.execute("""CREATE TABLE IF NOT EXISTS partner_inquiries(
        reference TEXT PRIMARY KEY,org TEXT NOT NULL,email TEXT NOT NULL,note TEXT NOT NULL,
        brief TEXT NOT NULL,submitted INTEGER NOT NULL,reviewed INTEGER NOT NULL DEFAULT 0)""")

def submit_partnership(p,h):
    v=p.payload(h,4096)
    if set(v)!={'org','email','note','consent','proposal','edition'} or v['consent'] is not True:
        return h.respond({'error':'필수 항목과 동의를 확인하세요.'},400)
    brief=proposal_snapshot(p,v,True)
    if not brief:return h.respond({'error':'새로고침 후 제안서를 다시 선택해 주세요.'},409)
    if not all(isinstance(v[k],str) for k in ('org','email','note')):raise ValueError()
    org,email,note=(v[k].strip() for k in ('org','email','note'))
    if (not 1<=len(org)<=80 or not org.isprintable() or len(note)>400 or
            any(not ch.isprintable() and ch not in '\n\r\t' for ch in note) or len(email)>160 or
            not re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+",email)):
        return h.respond({'error':'기관명, 회신 이메일과 문의 내용을 확인해 주세요.'},400)
    with p.legacy.db() as c:
        project_tables(c)
        now=p.now()
        # Retrying a submission after a network timeout must not make a new request.
        dup=c.execute('SELECT reference FROM partner_inquiries WHERE org=? AND email=? AND note=? AND brief=? AND submitted>=?',
                      (org,email,note,brief,now-600)).fetchone()
        if dup:return h.respond({'reference':dup['reference'][:8].upper()},202)
        if c.execute('SELECT count(*) FROM partner_inquiries').fetchone()[0]>=500:
            return h.respond({'error':'지금은 문의 접수가 어렵습니다. 잠시 후 다시 시도하세요.'},429)
        rid=secrets.token_hex(16)
        c.execute('INSERT INTO partner_inquiries(reference,org,email,note,brief,submitted) VALUES(?,?,?,?,?,?)',
                  (rid,org,email,note,brief,now))
    h.respond({'reference':rid[:8].upper()},202)

def partnerships(p,h,user,write):
    if not user or user['role']!='admin':
        return h.respond({'error':'관리자 권한이 필요합니다.'},403)
    if write and not p.same_secret(h.headers.get('X-CSRF-Token',''),user['csrf']):
        return h.respond({'error':'다시 로그인하세요.'},403)
    with p.legacy.db() as c:
        project_tables(c)
        if not write:
            rows=c.execute('SELECT * FROM partner_inquiries ORDER BY reviewed ASC,submitted DESC,rowid DESC')
            return h.respond({'inquiries':[dict(r,brief=json.loads(r['brief'])) for r in rows],'csrf':user['csrf']})
        v=p.payload(h,1024)
        if (set(v)!={'reference','action'} or v['action'] not in ('review','close')
                or not isinstance(v['reference'],str) or not re.fullmatch('[0-9a-f]{32}',v['reference'])):
            return h.respond({'error':'처리 요청을 확인하세요.'},400)
        rid=v['reference']
        if v['action']=='review':
            changed=c.execute('UPDATE partner_inquiries SET reviewed=1 WHERE reference=? AND reviewed=0',(rid,))
            label='검토 시작'
        else:
            changed=c.execute('DELETE FROM partner_inquiries WHERE reference=? AND reviewed=1',(rid,))
            label='종료'
        if changed.rowcount!=1:return h.respond({'error':'상태가 변경됐습니다. 새로고침하세요.'},409)
        p.legacy.audit(c,user['name'],'기관 협력 문의 '+label+' · '+rid[:8].upper())
    h.respond({'ok':True})

def personal_project(p,h,user):
    with p.legacy.db() as c:
        project_tables(c)
        saved=c.execute('SELECT brief FROM staff_proposals WHERE uid=?',(user['id'],)).fetchone()
        return h.respond({'brief':json.loads(saved['brief']) if saved else None})


APPLY='/api/staff-apply'
REVIEW='/api/staff-applications'

def staff_queue(c):
    project_tables(c)
    c.execute("""CREATE TABLE IF NOT EXISTS staff_applications(
        request_id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
        label TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('staff','coach')),
        verifier TEXT NOT NULL, submitted INTEGER NOT NULL)""")

def request_access(p,h):
    v=p.payload(h,4096)
    fields={'name','password','label','kind','consent'}
    brief=None
    if set(v)==fields|{'proposal','edition'}:
        brief=proposal_snapshot(p,v,False)
        if not brief:return h.respond({'error':'새로고침 후 제안서를 다시 선택해 주세요.'},409)
    elif set(v)!=fields:
        return h.respond({'error':'신청 항목을 확인하세요.','reason':'invalid'},400)
    if v['consent'] is not True:
        return h.respond({'error':'가입 신청 항목과 동의를 확인하세요.','reason':'invalid'},400)
    name,password,label,kind=(v[k] for k in ('name','password','label','kind'))
    if (not isinstance(name,str) or not re.fullmatch('[A-Za-z0-9_.-]{3,40}',name)
            or not isinstance(password,str) or not 12<=len(password)<=128 or not password.strip()
            or not isinstance(label,str) or not re.fullmatch(r"[가-힣a-zA-Z0-9 ._'·-]{1,32}",label.strip())
            or not re.search('[가-힣a-zA-Z0-9]',label) or kind not in ('staff','coach')):
        return h.respond({'error':'이름과 아이디 형식, 비밀번호 길이를 확인하세요.','reason':'invalid'},400)
    with p.legacy.db() as c:
        staff_queue(c)
        if (c.execute('SELECT 1 FROM users WHERE name=?',(name,)).fetchone() or
                c.execute('SELECT 1 FROM staff_applications WHERE name=?',(name,)).fetchone()):
            return h.respond({'error':'이미 사용 중이거나 신청된 아이디입니다.','reason':'taken'},409)
        if c.execute('SELECT count(*) FROM staff_applications').fetchone()[0]>=500:
            return h.respond({'error':'현재 신청이 많습니다. 관리자에게 문의하세요.','reason':'full'},429)
        rid=secrets.token_hex(16)
        c.execute('INSERT INTO staff_applications VALUES(?,?,?,?,?,?)',
                  (rid,name,label.strip(),kind,p.legacy.hashpw(password),p.now()))
        if brief:
            c.execute('INSERT INTO staff_proposals(request_id,brief,submitted) VALUES(?,?,?)',(rid,brief,p.now()))
    h.respond({'reference':rid[:8].upper()},202)

def review_access(p,h,user,write):
    if not user or user['role']!='admin':
        return h.respond({'error':'관리자 권한이 필요합니다.'},403)
    if write and not p.same_secret(h.headers.get('X-CSRF-Token',''),user['csrf']):
        return h.respond({'error':'다시 로그인하세요.'},403)
    with p.legacy.db() as c:
        staff_queue(c)
        if not write:
            rows=c.execute('''SELECT a.request_id,a.name,a.label,a.kind,a.submitted,b.brief
                FROM staff_applications a LEFT JOIN staff_proposals b ON b.request_id=a.request_id
                ORDER BY a.submitted DESC,a.rowid DESC''')
            data=[]
            for r in rows:
                entry=dict(r)
                brief=entry.pop('brief')
                if brief:entry['proposal']=json.loads(brief)
                data.append(entry)
            return h.respond({'pending':data,'csrf':user['csrf']})
        v=p.payload(h,1024)
        if (set(v)!={'request_id','decision'} or v['decision'] not in ('approve','reject')
                or not isinstance(v['request_id'],str) or not re.fullmatch('[0-9a-f]{32}',v['request_id'])):
            return h.respond({'error':'처리 요청을 확인하세요.'},400)
        rid=v['request_id']
        row=c.execute('SELECT * FROM staff_applications WHERE request_id=?',(rid,)).fetchone()
        if not row:
            return h.respond({'error':'이미 처리된 신청입니다. 새로고침하세요.','reason':'stale'},409)
        approve=v['decision']=='approve'
        if approve:
            # Only the pre-existing restricted role is available to new staff.
            try:
                new_user=c.execute("INSERT INTO users(name,secret,role,created) VALUES(?,?,'coach',?)",
                          (row['name'],row['verifier'],p.now()))
            except sqlite3.IntegrityError:
                return h.respond({'error':'이미 사용 중인 아이디입니다. 신청을 반려하고 새 아이디로 다시 신청하도록 안내하세요.','reason':'conflict'},409)
            c.execute('UPDATE staff_proposals SET uid=? WHERE request_id=? AND uid IS NULL',(new_user.lastrowid,rid))
        else:
            c.execute('DELETE FROM staff_proposals WHERE request_id=? AND uid IS NULL',(rid,))
        c.execute('DELETE FROM staff_applications WHERE request_id=?',(rid,))
        action='승인' if approve else '반려'
        p.legacy.audit(c,user['name'],f"직원 가입 {action} · {rid[:8].upper()} · {row['kind']}"+(' · '+row['name'] if approve else ''))
    h.respond({'ok':True})

def pending_login(p,h):
    # The status is shown only after matching the applicant's password.
    try:
        saved=h.rfile.tell()
        try:v=p.payload(h,4096)
        finally:h.rfile.seek(saved)
        name,password=p.legacy.validcred(v)
    except (TypeError,ValueError):
        return False
    with p.legacy.db() as c:
        if c.execute('SELECT 1 FROM users WHERE name=?',(name,)).fetchone():return False
        staff_queue(c)
        request=c.execute('SELECT request_id,verifier FROM staff_applications WHERE name=?',(name,)).fetchone()
        if request and p.legacy.checkpw(password,request['verifier']):
            info={'error':'관리자 승인 대기 중입니다.','reason':'pending','reference':request['request_id'][:8].upper()}
            brief=c.execute('SELECT brief FROM staff_proposals WHERE request_id=? AND uid IS NULL',(request['request_id'],)).fetchone()
            if brief:info['project']=json.loads(brief['brief'])['title']
            h.respond(info,403)
            return True
    return False


def staff_request(p,db,path,e,body):
    class Staff(Bridge,p.Staff):pass
    h=Staff(path,e,body)
    write=h.command=='POST'
    if not write and path=='/api/entry' and 'zenov_session=' not in h.headers.get('Cookie',''):
        h.respond({'signedIn':False})
        return h
    if not write and path=='/official-logo.png':
        h.file(p.STAFF/'official-logo.png')
        return h
    if not write and path=='/' and 'zenov_session=' not in h.headers.get('Cookie',''):
        h.file(p.STAFF/'login.html')
        return h
    mac=write and path in OWNER_ENDPOINTS
    if mac:
        if len(body)>4096:raise ValueError()
        if not throttle(db,e,'mac',24):
            h.respond({'error':TOO_MANY},429)
            return h
        if path=='/api/owner/challenge':
            mac_challenge(h,p.payload(h,4096))
            return h
    applying=write and path in (APPLY,INQUIRY)
    if applying:
        if len(body)>4096:raise ValueError()
        if not throttle(db,e,'staff-apply' if path==APPLY else 'partner-request',6):
            h.respond({'error':'신청 횟수가 많습니다. 10분 후 다시 시도하세요.','reason':'limited'},429)
            return h
    if not mac and not applying and path!='/api/login' and 'zenov_session=' not in h.headers.get('Cookie',''):
        h.respond({'error':'관리자 로그인이 필요합니다.'},401)
        return h
    if write and path in ('/api/login','/api/password') and not throttle(db,e,'staff',15):
        h.respond({'error':'잠시 후 다시 시도하세요.'},429)
        return h
    with staff_lock,tempfile.TemporaryDirectory(prefix='control-') as directory:
        temp=Path(directory)
        row=db.execute('SELECT staff,initial_verifier FROM installation WHERE id=1'+(' FOR UPDATE' if write else '')).fetchone()
        old=row['staff']
        f=temp/'zenov_local.sqlite3'
        p.legacy.DB=f
        p.legacy.UPLOADS=temp/'uploads'
        p.legacy.UPLOADS.mkdir()
        if old:
            f.write_bytes(reveal(old,b'staff:v1'))
        elif write and (path=='/api/login' or applying) and row['initial_verifier']:
            p.control.configure_data(temp)
            with p.legacy.db() as c:
                c.execute("INSERT INTO users(name,secret,role,created) VALUES(?,?,'admin',?)",('zenov_admin',row['initial_verifier'],p.now()))
        else:
            h.respond({'error':'관리자 로그인이 필요합니다.'},401)
            return h
        with p.legacy.db() as c:
            user=h.auth(c)
        if not write and path=='/api/entry':
            h.respond({'signedIn':bool(h.allowed(user))})
            return h
        if not mac and not applying and not h.allowed(user) and not (path=='/api/login' and write):
            if path=='/' and not write:h.file(p.STAFF/'login.html')
            else:h.respond({'error':'직원 인증이 필요합니다.'},401)
            return h
        if path=='/api/upload-media' and write:
            if user['role']!='admin' or not p.same_secret(h.headers.get('X-CSRF-Token',''),user['csrf']):
                h.respond({'error':'관리자 인증이 필요합니다.'},403)
                return h
            chunk=json.loads(body)
            if not isinstance(chunk,dict):raise ValueError()
            if 'batch' in chunk:
                batch=chunk.get('batch')
                i,n=chunk.get('part'),chunk.get('parts')
                data=chunk.get('data')
                if not (isinstance(batch,str) and re.fullmatch('[0-9a-f-]{36}',batch) and type(i)==type(n)==int and 0<=i<n<=6 and
                        isinstance(data,str) and 0<len(data)<=2800000 and re.fullmatch('[a-zA-Z0-9+/=]+',data)):
                    raise ValueError()
                stamp=int(time.time())
                key=hashlib.sha256((user['token']+batch).encode()).hexdigest()
                db.execute("DELETE FROM media WHERE id LIKE 'part-%%' AND id<%s",('part-'+str(stamp-3600)+'-',))
                if not throttle(db,e,'upload',90):
                    h.respond({'error':'업로드가 많습니다. 잠시 후 다시 시도하세요.'},429)
                    return h
                suffix='-'+key+'-'
                if i<n-1:
                    db.execute("DELETE FROM media WHERE id LIKE %s",('part-%'+suffix+str(i),))
                    mark='part-'+str(stamp)+suffix+str(i)
                    db.execute("INSERT INTO media(id,body) VALUES(%s,%s)",(mark,protect(data.encode(),mark.encode())))
                    h.respond({'received':i+1})
                    return h
                parts=db.execute("DELETE FROM media WHERE id LIKE %s RETURNING id,body",('part-%'+suffix+'%',)).fetchall()
                prev={int(x['id'].rsplit('-',1)[-1]):reveal(x['body'],x['id'].encode()).decode() for x in parts}
                if set(prev)!=set(range(i)):raise ValueError()
                chunk['data']=''.join(prev[j] for j in range(i))+data
                if len(chunk['data'])>16777216:raise ValueError()
                body=json.dumps(chunk).encode()
                h.rfile=io.BytesIO(body)
                h.headers.replace_header('Content-Length',str(len(body)))
        if path.startswith('/assets/cms-') or path in ('/api/publish','/api/rollback'):
            wanted=path.split('/')[-1]
            for item in db.execute('SELECT id,body FROM media WHERE id=%s OR (%s AND left(id,4)=\'cms-\')',(wanted,write)):
                if re.fullmatch(r'cms-[a-f0-9]{32}\.(mp3|wav|mp4)',item['id']):
                    (p.legacy.UPLOADS/item['id']).write_bytes(reveal(item['body'],item['id'].encode()))
            if not write and re.fullmatch(r'cms-[a-f0-9]{32}\.(mp3|wav|mp4)',wanted) and (p.legacy.UPLOADS/wanted).is_file():
                if user['role']!='admin':
                    h.respond({'error':'관리자 권한이 필요합니다.'},403)
                else:
                    if not h.headers.get('Range') and (p.legacy.UPLOADS/wanted).stat().st_size>3*1024*1024:
                        h.headers['Range']='bytes=0-'
                    h.file(p.legacy.UPLOADS/wanted)
                return h
        if applying:
            if path==INQUIRY:submit_partnership(p,h)
            else:request_access(p,h)
        elif path==INBOX:
            partnerships(p,h,user,write)
        elif path==MY_PROJECT and not write:
            personal_project(p,h,user)
        elif path==REVIEW:
            review_access(p,h,user,write)
        elif write and path=='/api/login' and pending_login(p,h):
            return h
        elif mac:
            owner_action(p,db,h,path.rsplit('/',1)[1])
        elif path=='/api/password-policy' and not write:
            with p.legacy.db() as c:
                required=is_owner(user)
                ready=required and enrolled(factor(c,user['id']))
            h.respond({'totp':required,'enrolled':ready,'csrf':user['csrf']})
        elif path=='/api/password' and write:
            if not p.same_secret(h.headers.get('X-CSRF-Token',''),user['csrf']):
                h.respond({'error':'다시 로그인하세요.'},403)
                return h
            values=p.payload(h,4096)
            current=values.get('current')
            new=values.get('password')
            if not isinstance(current,str) or not p.legacy.checkpw(current,user['secret']):
                h.respond({'error':'현재 비밀번호가 맞지 않습니다.'},401)
                return h
            if not isinstance(new,str) or not 12<=len(new)<=128 or not new.strip() or current==new:
                h.respond({'error':'현재와 다른 비밀번호를 12~128자로 입력하세요.'},400)
                return h
            with p.legacy.db() as c:
                if is_owner(user):
                    row=factor(c,user['id'])
                    if not enrolled(row):
                        h.respond({'error':NEED_SETUP},409)
                        return h
                    if not check_factor(db,c,h,row,values.get('code'),'change'):return h
                rotate(p,c,user,new,'온라인 비밀번호 변경')
            h.respond({'ok':True},cookie='zenov_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0')
        elif write:h.do_POST()
        else:h.do_GET()
        if write and h.status<300:
            with sqlite3.connect(f) as s:s.execute('PRAGMA wal_checkpoint(TRUNCATE)')
            db.execute('UPDATE installation SET staff=%s,initial_verifier=NULL WHERE id=1',(protect(f.read_bytes(),b'staff:v1'),))
            if path=='/api/upload-media':
                for media in p.legacy.UPLOADS.iterdir():
                    db.execute('INSERT INTO media VALUES(%s,%s) ON CONFLICT DO NOTHING',(media.name,protect(media.read_bytes(),media.name.encode())))
    return h

def member_request(p,db,path,e,body):
    class Customer(Bridge,p.Customer):pass
    h=Customer(path,e,body)
    if h.command=='POST':
        if path in ('/member/register','/member/login','/member/delete') and not throttle(db,e,'member',35):
            h.fail(429,'잠시 후 다시 시도하세요.')
            return h
        if path=='/member/delete':
            raw=p.payload(h,4096)
            with customer_db() as c:user=p.identity(c,h.headers)
            pw=raw.get('password')
            if not user or not p.same_secret(h.headers.get('X-CSRF-Token',''),user['csrf']) or not isinstance(pw,str) or not p.legacy.checkpw(pw,user['secret']):
                h.fail(403,'비밀번호를 확인해 주세요.')
            else:
                db.execute('DELETE FROM actions WHERE uid=%s',(user['id'],))
                db.execute('DELETE FROM members WHERE id=%s',(user['id'],))
                h.respond({'ok':True},cookie='life_session=; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=0')
        else:h.do_POST()
    else:h.do_GET()
    return h

def app(e,start):
    def fail(code,msg):
        start(str(code)+' '+HTTPStatus(code).phrase,[('Content-Type','application/json; charset=utf-8'),('Cache-Control','no-store')])
        return [json.dumps({'error':msg}).encode()]
    if e.get('HTTP_HOST')!=HOST:return fail(404,'Not found')
    if e.get('REQUEST_METHOD') not in ('GET','HEAD','POST'):return fail(405,'Method not allowed')
    try:
        params=parse_qs(e.get('QUERY_STRING',''))
        routes=params.get('zroute',[])
        if len(routes)!=1:return fail(404,'Not found')
        path='/'+routes[0].lstrip('/')
        if not re.fullmatch(r'/(?:control|member|life)(?:/[A-Za-z0-9_.\-/]*)?',path) or '..' in path or '//' in path:return fail(404,'Not found')
        staff=path=='/control' or path.startswith('/control/')
        if staff:path=path[8:] or '/'
        write=e['REQUEST_METHOD']=='POST'
        if write and (e.get('HTTP_ORIGIN')!=ORIGIN or e.get('CONTENT_TYPE','').split(';')[0]!='application/json'):return fail(403,'Invalid request')
        n=int(e.get('CONTENT_LENGTH') or 0)
        if not 0<=n<=(4250000 if staff and path=='/api/upload-media' else 2000000 if path=='/member/records' else 450000 if staff else 4096):return fail(413,'Request too large')
        body=e['wsgi.input'].read(n) if write else b''
        with connect() as db:
            db.execute('SET LOCAL search_path=zenov_life,pg_catalog')
            db.execute("SET LOCAL lock_timeout='6s'")
            token=conn.set(db)
            try:
                p=load_release(db)
                h=(staff_request if staff else member_request)(p,db,path,e,body)
            finally:conn.reset(token)
        return h.result(start)
    except (ValueError,TypeError,UnicodeError,OverflowError,RecursionError):return fail(400,'입력 내용을 확인해 주세요.')
    except Exception as exc:
        print('ZENOV service failure',type(exc).__name__,flush=True)
        return fail(503,'일시적으로 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.')
