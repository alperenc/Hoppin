"""Integration test against a disposable LOCAL Supabase stack only."""
import json, sys, urllib.error, urllib.request, uuid
from pathlib import Path
from urllib.parse import urlparse
from PIL import Image
from io import BytesIO

env={}
for line in Path(sys.argv[1]).read_text().splitlines():
    if '=' in line:
        k,v=line.split('=',1);env[k.strip()]=v.strip().strip('"').strip("'")
root=env['API_URL'].rstrip('/')
assert urlparse(root).hostname in ('127.0.0.1','localhost') and urlparse(root).port==55321, 'Only disposable local QA permitted'
anon=env['ANON_KEY'];service=env['SERVICE_ROLE_KEY']

def request(path,method='GET',token=anon,data=None,ctype='application/json',expected=None):
    key=service if token==service else anon
    headers={'apikey':key,'Authorization':'Bearer '+token,'Content-Type':ctype,'Prefer':'return=representation'}
    body=(json.dumps(data).encode() if isinstance(data,(dict,list)) else data)
    req=urllib.request.Request(root+path,data=body,method=method,headers=headers)
    try:
        with urllib.request.urlopen(req,timeout=15) as response:
            status=response.status;raw=response.read()
    except urllib.error.HTTPError as e:
        status=e.code;raw=e.read()
    if expected is not None: assert status in expected,(path,status,raw[:250])
    else: assert 200<=status<300,(path,status,raw[:250])
    try:return status,json.loads(raw or b'null')
    except ValueError:return status,raw

def user(name):
    email=name+'@example.test';password='FixtureLocal-Only-12345!'
    _,created=request('/auth/v1/admin/users','POST',service,{'email':email,'password':password,'email_confirm':True})
    uid=created['id']
    _,session=request('/auth/v1/token?grant_type=password','POST',anon,{'email':email,'password':password})
    token=session['access_token']
    request('/rest/v1/profiles','POST',service,{'id':uid,'username':name,'display_name':'Synthetic '+name})
    return uid,token

suffix=uuid.uuid4().hex[:8]
owner,owner_token=user('mediaowner'+suffix)
viewer,viewer_token=user('mediaviewer'+suffix)
_,city=request('/rest/v1/cities','POST',service,{'city':'Local media QA City '+suffix,'country':'Test','latitude':41,'longitude':12})
city_id=city[0]['id']
_,beer=request('/rest/v1/beers','POST',service,{'name':'Synthetic Test Lager '+suffix,'style':'lager','created_by':owner})
beer_id=beer[0]['id']
image=Image.new('RGB',(4,4),(22,87,69)); out=BytesIO();image.save(out,format='PNG');png=out.getvalue()
print('All fixture data confined to local test stack.')
_,cats=request('/rest/v1/rpc/hoppin_experience_categories','POST',owner_token,{})
assert len(cats)==11
_,legacy=request('/rest/v1/rpc/hoppin_experience_capabilities','POST',owner_token,{})
assert legacy is False
for name,table,extra in [
  ('beer','checkins',{'beer_id':beer_id}),
  ('coffee','experience_checkins',{'experience_category':'coffee','experience_name':'Synthetic coffee','experience_detail':'Espresso'})
]:
    obj=f'{owner}/checkins/{name}-fixture.png'
    request('/storage/v1/object/hoppin-checkins/'+obj,'POST',viewer_token,png,'image/png',expected={400,401,403})
    request('/storage/v1/object/hoppin-checkins/'+obj,'POST',owner_token,png,'image/png')
    _,stamp=request('/rest/v1/'+table,'POST',owner_token,dict(profile_id=owner,scope='city',city_id=city_id,privacy='private',rating=5,photo_urls=[obj],**extra))
    assert stamp[0]['photo_urls']==[obj] and stamp[0]['rating']==5
    _,signed=request('/storage/v1/object/sign/hoppin-checkins/'+obj,'POST',owner_token,{'expiresIn':60})
    assert signed.get('signedURL') or signed.get('signedUrl')
    request('/storage/v1/object/sign/hoppin-checkins/'+obj,'POST',viewer_token,{'expiresIn':60},expected={400,401,403,404})
    request('/storage/v1/object/public/hoppin-checkins/'+obj,'GET',anon,expected={400,401,403,404})
    _,outside=request('/rest/v1/'+table+'?id=eq.'+stamp[0]['id'],'GET',viewer_token)
    assert outside==[],outside
    print(name,'authenticated photo upload and save passed; private row and image inaccessible to outside account/anon')
print('PASS local API, authentication, photo storage, two stamp types, privacy, and rating.')
