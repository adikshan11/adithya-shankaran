"""Writes src/ai-usage.json: daily activity of the AI coding tools on this computer.
Claude Code and Codex count tokens (cache reads included). The others keep no usable token counts, so they count
messages. Only daily totals are kept: no prompts, file names or project names. Run: python3 -I scripts/ai_usage.py
Days already in the file are kept at their highest value, because old session logs get cleaned up."""
import collections
import datetime as dt
import glob
import json
import os
import sqlite3
import subprocess

IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
HOME = os.path.expanduser('~')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'ai-usage.json')


def day(stamp):
    return dt.datetime.fromisoformat(stamp.replace('Z', '+00:00')).astimezone(IST).date().isoformat()


def lines(path):
    if path.endswith('.zst'):
        return subprocess.run(['zstd', '-dcq', path], capture_output=True, text=True, check=True).stdout.splitlines()
    return open(path, errors='ignore')


def claude():
    totals, seen = collections.Counter(), set()
    for path in glob.glob(HOME + '/.claude/projects/**/*.jsonl', recursive=True):
        for line in lines(path):
            if '"usage"' not in line:
                continue
            try:
                record = json.loads(line)
                message = record['message']
                usage = message['usage']
                key = (message.get('id'), record.get('requestId'))
                stamp = record['timestamp']
            except (ValueError, KeyError, TypeError):
                continue
            if key in seen:
                continue
            seen.add(key)
            totals[day(stamp)] += sum(usage.get(name) or 0 for name in (
                'input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'))
    return totals


def codex():
    totals, seen = collections.Counter(), set()
    paths = glob.glob(HOME + '/.codex/sessions/**/*.jsonl*', recursive=True)
    paths += glob.glob(HOME + '/.codex/archived_sessions/**/*.jsonl*', recursive=True)
    for path in paths:
        last = 0
        for line in lines(path):
            if 'token_count' not in line:
                continue
            try:
                record = json.loads(line)
                usage = record['payload']['info']['total_token_usage']
                total = usage['total_tokens']
                stamp = record['timestamp']
            except (ValueError, KeyError, TypeError):
                continue
            step = total - last if total >= last else total  # the running total restarts after a reset
            last = total
            if (stamp, total) not in seen:  # a forked session repeats its parent's records
                seen.add((stamp, total))
                totals[day(stamp)] += step
    return totals


def stamped(paths, fields, wanted=None):
    """Messages per day from JSON-lines logs that carry a timestamp."""
    totals = collections.Counter()
    for path in paths:
        for line in lines(path):
            try:
                record = json.loads(line)
                stamp = next(record[name] for name in fields if record.get(name))
                if wanted is None or record.get('type') == wanted:
                    totals[day(stamp) if isinstance(stamp, str) else epoch(stamp)] += 1
            except (ValueError, KeyError, TypeError, AttributeError, StopIteration):
                continue
    return totals


def epoch(value):
    return dt.datetime.fromtimestamp(value / 1000 if value > 1e11 else value, IST).date().isoformat()


def rows(path, query):
    if not os.path.exists(path):
        return []
    with sqlite3.connect('file:' + path.replace(' ', '%20') + '?mode=ro', uri=True) as store:
        return store.execute(query).fetchall()


def antigravity():
    return stamped(glob.glob(HOME + '/.gemini/antigravity*/brain/*/.system_generated/logs/transcript.jsonl'),
                   ('created_at',), 'USER_INPUT')


def gemini():
    return stamped(glob.glob(HOME + '/.gemini/tmp/*/chats/*.json*'), ('timestamp',), 'user')


def grok():
    return stamped(glob.glob(HOME + '/.grok/sessions/**/*.jsonl', recursive=True), ('timestamp', 'ts', 'created_at'))


def copilot():
    totals = stamped(glob.glob(HOME + '/.copilot/session-state/**/*.jsonl', recursive=True), ('timestamp',))
    for (stamp,) in rows(HOME + '/.copilot/data.db', 'select created_at from sessions'):
        totals[day(stamp)] += 1
    return totals


def cursor():
    totals = collections.Counter()
    store = HOME + '/Library/Application Support/Cursor/User/globalStorage/state.vscdb'
    for (value,) in rows(store, "select value from cursorDiskKV where key like 'bubbleId:%'"):
        try:
            totals[day(json.loads(value)['createdAt'])] += 1
        except (ValueError, KeyError, TypeError, AttributeError):
            continue
    return totals


TOOLS = {'claude': claude, 'codex': codex, 'antigravity': antigravity, 'gemini': gemini, 'cursor': cursor,
         'copilot': copilot, 'grok': grok}

old = {}
if os.path.exists(OUT):
    with open(OUT) as handle:
        old = {name: counts for name, counts in json.load(handle)['days'] if isinstance(counts, dict)}
days = {name: dict(counts) for name, counts in old.items()}
for tool, read in TOOLS.items():
    for name, value in read().items():
        if value:
            entry = days.setdefault(name, {})
            entry[tool] = max(value, entry.get(tool, 0))
with open(OUT, 'w') as handle:
    json.dump({'updated': dt.datetime.now(IST).date().isoformat(), 'days': sorted(days.items())}, handle,
              separators=(',', ':'))
    handle.write('\n')
for tool in TOOLS:
    found = sorted(name for name, counts in days.items() if tool in counts)
    print(tool, len(found), found[:1], found[-1:], sum(days[name][tool] for name in found))
