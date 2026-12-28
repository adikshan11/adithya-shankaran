"""Writes src/ai-usage.json: tokens per day for Claude Code and Codex on this computer, cache reads included.
Only daily totals are kept: no prompts, file names or project names. Run: python3 -I scripts/ai_usage.py
Days already in the file are kept at their highest value, because old session logs get cleaned up."""
import collections
import datetime as dt
import glob
import json
import os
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


old = {}
if os.path.exists(OUT):
    with open(OUT) as handle:
        old = {name: (a, b) for name, a, b in json.load(handle)['days']}
first, second = claude(), codex()
days = [[name, max(first[name], old.get(name, (0, 0))[0]), max(second[name], old.get(name, (0, 0))[1])]
        for name in sorted(set(first) | set(second) | set(old))]
days = [entry for entry in days if entry[1] or entry[2]]
with open(OUT, 'w') as handle:
    json.dump({'updated': dt.datetime.now(IST).date().isoformat(), 'days': days}, handle, separators=(',', ':'))
    handle.write('\n')
print('days', len(days), 'claude', sum(d[1] for d in days), 'codex', sum(d[2] for d in days))
