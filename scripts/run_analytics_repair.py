#!/usr/bin/env python3
"""
Rebuilds term_analytics CanvasCache after a sync run.
Fetches each course's data file, detects term/week numbers, and uploads
a fresh analytics JSON. Keeps the StaffDetail/StaffDashboard pages accurate.

Schedule: run ~30 min after trigger_sync.py --force finishes.
"""

import json, re, urllib.request, urllib.error, ssl, time, sys

ssl_ctx = ssl._create_unverified_context()
BASE_URL = 'https://base44.app/api/apps/69df5d3ec79457be8c063fd2'
HEADERS  = {'Content-Type': 'application/json'}


def api(path, method='GET', body=None):
    url = BASE_URL + path
    data = json.dumps(body).encode() if body is not None else None
    req  = urllib.request.Request(url, data=data, headers=HEADERS, method=method)
    with urllib.request.urlopen(req, timeout=60, context=ssl_ctx) as r:
        return json.loads(r.read())


def list_entity(name, limit=5000):
    return api(f'/entities/{name}?limit={limit}')


def fetch_url(url):
    req = urllib.request.Request(url)
    with urllib.request.urlopen(req, timeout=30, context=ssl_ctx) as r:
        return json.loads(r.read())


# ── Term detection (mirrors sync worker) ─────────────────────────────────────
def week_to_term(w):
    return 1 if w <= 7 else 2 if w <= 16 else 3 if w <= 23 else 4


def detect_term(name):
    if not name: return None
    n = name.lower()
    m = re.search(r'(?:term|quarter|kwartaal|kw\.?)\s*[:\-–]?\s*(\d)', n, re.I)
    if m:
        t = int(m.group(1)); return t if 1 <= t <= 4 else None
    m = re.search(r'(?:^|\s|[_\-/])t\s*([1-4])(?:\s|[_\-/WwKk]|$)', n)
    if m: return int(m.group(1))
    m = re.search(r'(?:weeks?|weke?|wk)\s*[:\-–]?\s*(\d+)', n, re.I) or re.search(r'\bw(\d+)\b', n, re.I)
    if m: return week_to_term(int(m.group(1)))
    m = re.search(r'(?:module|unit|lesson|chapter|section|topic|deel|les\b|eenheid|hoofstuk|onderwerp)\s*[:\-–]?\s*(\d+)', n, re.I)
    if m: return week_to_term(int(m.group(1)))
    m = re.match(r'^\s*(\d+)\s*[.\-:)]', n)
    if m:
        w = int(m.group(1))
        if 1 <= w <= 30: return week_to_term(w)
    m = re.search(r'[.\-:\s](\d+)\s*$', n)
    if m:
        w = int(m.group(1))
        if 1 <= w <= 30: return week_to_term(w)
    return None


def detect_week(name, t):
    if not t or not name: return 0
    n = name.lower()
    off = {1: 0, 2: 7, 3: 16, 4: 23}
    has_exp = bool(re.search(r'(?:term|quarter|kwartaal|kw\.?)\s*\d', n, re.I) or
                   re.search(r'(?:^|\s|[_\-/])t\s*[1-4](?:\s|[_\-/WwKk]|$)', n))
    m = re.search(r'(?:weeks?|weke?|wk)\s*[:\-–]?\s*(\d+)', n, re.I) or re.search(r'\bw(\d+)\b', n, re.I)
    if m:
        r_ = int(m.group(1))
        return max(1, r_) if (has_exp or r_ <= 10) else r_ - off.get(t, 0)
    m = re.search(r'(?:module|unit|lesson|chapter|section|topic|deel|les\b|eenheid|hoofstuk|onderwerp)\s*[:\-–]?\s*(\d+)', n, re.I)
    if m: return int(m.group(1)) - off.get(t, 0)
    m = re.match(r'^\s*(\d+)\s*[.\-:)]', n)
    if m:
        r_ = int(m.group(1))
        if 1 <= r_ <= 30: return r_ - off.get(t, 0)
    m = re.search(r'[.\-:\s](\d+)\s*$', n)
    if m:
        r_ = int(m.group(1))
        if 1 <= r_ <= 30: return r_ - off.get(t, 0)
    return 0


# ── Main ──────────────────────────────────────────────────────────────────────
def main():
    print('Loading sync rows and cache...')
    sync_rows  = list_entity('CanvasStaffCourseSync')
    cache_rows = list_entity('CanvasCache')

    existing = next((r for r in cache_rows if r.get('cache_key') == 'term_analytics'), None)
    analytics = {}
    if existing and existing.get('data_json'):
        dj = existing['data_json']
        if dj.startswith('http'):
            try: analytics = fetch_url(dj)
            except: pass
        else:
            try: analytics = json.loads(dj)
            except: pass

    print(f'Existing analytics: {len(analytics)} courses | Sync rows: {len(sync_rows)}')

    # Unique courses missing analytics
    seen, to_process = set(), []
    for r in sync_rows:
        cid = str(r.get('course_id', ''))
        if cid in seen: continue
        seen.add(cid)
        if cid not in analytics and r.get('course_data_url'):
            to_process.append(r)

    print(f'Missing from analytics: {len(to_process)}')

    fixed = failed = 0
    for i, r in enumerate(to_process):
        try:
            data = fetch_url(r['course_data_url'])
            tb = {1: 0, 2: 0, 3: 0, 4: 0}
            wb = {}
            for mod in data.get('modules', []):
                t = detect_term(mod.get('name', ''))
                if t and 1 <= t <= 4:
                    tb[t] += 1
                    w = detect_week(mod.get('name', ''), t)
                    if w >= 1:
                        wb.setdefault(t, {})
                        wb[t][w] = wb[t].get(w, 0) + 1
            analytics[str(r['course_id'])] = {'term_breakdown': tb, 'week_breakdown': wb}
            fixed += 1
        except Exception as e:
            print(f'  Failed {r.get("course_id")}: {e}')
            failed += 1
        if (i + 1) % 50 == 0:
            print(f'  Progress: {i+1}/{len(to_process)}')
        time.sleep(0.05)

    print(f'Done. Fixed: {fixed} | Failed: {failed} | Total courses: {len(analytics)}')

    # Upload analytics JSON as file (too large for inline storage)
    analytics_json = json.dumps(analytics).encode()
    print(f'Analytics size: {len(analytics_json)} bytes — uploading...')

    # Use Base44 file upload endpoint
    import urllib.parse
    boundary = 'RepairBoundary12345'
    body = (
        f'--{boundary}\r\n'
        f'Content-Disposition: form-data; name="file"; filename="term_analytics.json"\r\n'
        f'Content-Type: application/json\r\n\r\n'
    ).encode() + analytics_json + f'\r\n--{boundary}--\r\n'.encode()

    upload_req = urllib.request.Request(
        f'{BASE_URL}/integrations/Core/UploadFile',
        data=body,
        headers={'Content-Type': f'multipart/form-data; boundary={boundary}'},
        method='POST',
    )
    with urllib.request.urlopen(upload_req, timeout=60, context=ssl_ctx) as resp:
        result = json.loads(resp.read())
    file_url = result.get('file_url', '')
    print(f'Uploaded to: {file_url[:80]}')

    payload = {'cache_key': 'term_analytics', 'data_json': file_url,
               'updated_at': __import__('datetime').datetime.utcnow().isoformat() + 'Z'}
    if existing:
        api(f'/entities/CanvasCache/{existing["id"]}', 'PUT', payload)
    else:
        api('/entities/CanvasCache', 'POST', payload)
    print('Cache updated. Analytics repair complete.')


if __name__ == '__main__':
    main()
