#!/usr/bin/env python3
"""
Triggers a full Canvas → Base44 sync by calling the Base44 cloud function.
Run this from your PC whenever you want fresh data, or schedule it with
Task Scheduler (Windows) / cron (Mac/Linux).

Usage:
    python scripts/trigger_sync.py          # normal sync (pending/failed only)
    python scripts/trigger_sync.py --force  # re-sync everything from Canvas

No credentials needed — the cloud function has the Canvas token.
"""

import urllib.request
import urllib.error
import ssl
import json
import time
import sys

# Mac/Windows often lack bundled SSL certs — safe to skip for our own endpoint
ssl_ctx = ssl._create_unverified_context()

BASE44_URL = 'https://base44.app/api/apps/69df5d3ec79457be8c063fd2/functions/syncStaffCoursesWorker'
FORCE      = '--force' in sys.argv


def call_sync(force=False, force_page=0):
    payload = json.dumps({'force': force, 'force_page': force_page}).encode()
    req     = urllib.request.Request(
        BASE44_URL,
        data=payload,
        headers={'Content-Type': 'application/json'},
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=120, context=ssl_ctx) as r:
        return json.loads(r.read())


def main():
    mode = 'FORCE (re-syncing everything)' if FORCE else 'NORMAL (pending/failed only)'
    print(f'Starting Canvas sync — {mode}')
    print('-' * 50)

    page = 0
    for batch in range(1, 200):
        try:
            data       = call_sync(force=FORCE, force_page=page if FORCE else 0)
            synced     = data.get('synced',     0)
            total      = data.get('total',      0)
            pending    = data.get('pending',     0)
            failed     = data.get('failed',      0)
            done       = data.get('done',        False)
            force_done = data.get('force_done',  False)
            processed  = data.get('processed_this_run', 0)
            skipped    = data.get('skipped_unchanged', 0)
            pct        = round((page * 30 + processed + skipped) / total * 100) if total and FORCE else (round(synced / total * 100) if total else 0)

            bar    = ('█' * min(pct // 5, 20)).ljust(20)
            status = f'Batch {batch:02d} | [{bar}] {pct}% | {synced}/{total} synced'
            if failed:   status += f' | {failed} failed'
            if FORCE:    status += f' | page {page} ({processed} updated, {skipped} skipped)'
            print(status)

            if FORCE:
                if force_done:
                    print('-' * 50)
                    print(f'Done! {synced} courses synced, {failed} failed.')
                    break
                page += 1
            else:
                if done or pending == 0:
                    print('-' * 50)
                    print(f'Done! {synced} courses synced, {failed} failed.')
                    break

            time.sleep(2)

        except KeyboardInterrupt:
            print('\nStopped by user.')
            break
        except Exception as e:
            print(f'Batch {batch} error: {e} — retrying in 10s…')
            time.sleep(10)


if __name__ == '__main__':
    main()
