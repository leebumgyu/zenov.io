"""Readiness gate while the public site is in maintenance."""
import os,json
from urllib.parse import urlsplit
import certifi, psycopg

def app(environ, start_response):
    ok=False
    site=os.getenv("VERCEL_PROJECT_PRODUCTION_URL","")
    dsn=os.getenv('DATABASE_URL') or os.getenv('POSTGRES_URL') or os.getenv('POSTGRES_URL_NON_POOLING')
    if dsn:
        try:
            with psycopg.connect(dsn,connect_timeout=7,sslmode='verify-full',sslrootcert=certifi.where(),prepare_threshold=None) as db:
                ok=db.execute('SELECT 1').fetchone()[0]==1
        except Exception:
            pass
    result={'available':ok,'service':site if site.endswith('.vercel.app') else '', 'status':'ready' if ok else ('pending' if dsn else 'unconfigured')}
    start_response('200 OK',[('Content-Type','application/json'),('Cache-Control','no-store')])
    return [json.dumps(result).encode()]
