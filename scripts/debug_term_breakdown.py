#!/usr/bin/env python3
"""
Checks whether term_breakdown is stored in CanvasStaffCourseSync rows.
Fetches a sample directly from the Base44 API.
"""
import urllib.request
import urllib.error
import ssl
import json

ssl_ctx = ssl._create_unverified_context()

APP_ID    = '69df5d3ec79457be8c063fd2'
BASE_URL  = f'https://base44.app/api/apps/{APP_ID}/entities/CanvasStaffCourseSync'

def fetch_rows(limit=5):
    req = urllib.request.Request(
        f'{BASE_URL}?limit={limit}',
        headers={'Content-Type': 'application/json'},
        method='GET',
    )
    with urllib.request.urlopen(req, timeout=30, context=ssl_ctx) as r:
        return json.loads(r.read())

rows = fetch_rows(10)
if not rows:
    print('No rows returned — check auth or entity name')
else:
    print(f'Fetched {len(rows)} rows\n')
    has_tb  = sum(1 for r in rows if r.get('term_breakdown'))
    has_wb  = sum(1 for r in rows if r.get('week_breakdown'))
    print(f'term_breakdown present: {has_tb}/{len(rows)}')
    print(f'week_breakdown present: {has_wb}/{len(rows)}')
    print()
    # Show first row's fields
    r0 = rows[0]
    print('Sample row keys:', list(r0.keys()))
    print('term_breakdown value:', r0.get('term_breakdown'))
    print('week_breakdown value:', r0.get('week_breakdown'))
    print('sync_status:', r0.get('sync_status'))
    print('course_title:', r0.get('course_title'))
