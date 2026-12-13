import os, hashlib, hmac, json, re
import psycopg, certifi
from psycopg.rows import dict_row

def connect():
    url=os.getenv('DATABASE_URL') or os.getenv('POSTGRES_URL') or os.getenv('POSTGRES_URL_NON_POOLING')
    return psycopg.connect(url,connect_timeout=8,sslmode='verify-full',sslrootcert=certifi.where(),prepare_threshold=None,row_factory=dict_row)

SCHEMA="""
CREATE SCHEMA IF NOT EXISTS zenov_life;
SET LOCAL search_path=zenov_life,pg_catalog;
CREATE TABLE IF NOT EXISTS installation(id int PRIMARY KEY CHECK (id=1), release_key bytea NOT NULL, initial_verifier text, staff bytea);
CREATE TABLE IF NOT EXISTS members(id serial PRIMARY KEY,name text NOT NULL, secret text NOT NULL,nickname text NOT NULL,created bigint NOT NULL,
enabled integer NOT NULL DEFAULT 1, recommendation text NOT NULL DEFAULT 'ch01', body text NOT NULL DEFAULT '{}',revision integer NOT NULL DEFAULT 0,
edited bigint, version integer NOT NULL DEFAULT 0, consent_at timestamptz default now());
CREATE UNIQUE INDEX IF NOT EXISTS member_unique ON members(lower(name));
CREATE TABLE IF NOT EXISTS logins(digest text PRIMARY KEY,uid integer NOT NULL REFERENCES members(id) ON DELETE CASCADE,csrf text NOT NULL,expires bigint NOT NULL);
CREATE INDEX IF NOT EXISTS logins_member ON logins(uid);
CREATE INDEX IF NOT EXISTS logins_expiry ON logins(expires);
CREATE TABLE IF NOT EXISTS actions(actor text,uid integer,action text,at bigint);
CREATE TABLE IF NOT EXISTS throttle(id text PRIMARY KEY, requests integer NOT NULL,until_ts bigint NOT NULL);
CREATE TABLE IF NOT EXISTS media(id text PRIMARY KEY,body bytea NOT NULL);
REVOKE ALL ON SCHEMA zenov_life FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA zenov_life FROM PUBLIC;
"""
def app(e,start):
    def reply(status,msg):
        start(status,[('Content-Type','application/json'),('Cache-Control','no-store')])
        return [json.dumps({'state':msg}).encode()]
    if e.get('HTTP_HOST')!='www.zenov.io' or e.get('REQUEST_METHOD')!='POST' or e.get('CONTENT_TYPE')!='application/json':
        return reply('404 Not Found','unavailable')
    try:
        n=int(e.get('CONTENT_LENGTH') or 0)
        if not 0<n<512:return reply('400 Bad Request','rejected')
        raw=e['wsgi.input'].read(n)
        if not hmac.compare_digest(hashlib.sha256(raw).hexdigest(),'7287f9798d367e89c78d6e5ee45512b2853715e891beb2ce5734d9a9a29794db'):
            return reply('403 Forbidden','rejected')
        obj=json.loads(raw)
        with connect() as db:
            db.execute(SCHEMA)
            result=db.execute('INSERT INTO installation(id,release_key,initial_verifier) VALUES(1,%s,%s) ON CONFLICT DO NOTHING',
                             (bytes.fromhex(obj['key']),obj['verifier']))
            same=db.execute('SELECT release_key FROM installation WHERE id=1').fetchone()
            if same['release_key']!=bytes.fromhex(obj['key']):return reply('409 Conflict','exists')
        return reply('200 OK','prepared')
    except Exception:
        return reply('503 Service Unavailable','unavailable')
