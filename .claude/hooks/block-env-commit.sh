#!/bin/bash
# PreToolUse hook: 擋下試圖 git add/commit .env 的 Bash 指令
input=$(cat)
cmd=$(echo "$input" | python3 -c "import json,sys; print(json.load(sys.stdin).get('tool_input',{}).get('command',''))")

if echo "$cmd" | grep -qE '(git add|git commit).*\.env($|[^.])'; then
  echo "Blocked: .env 不可進 git（密鑰管理規則，見 CLAUDE.md）。.env.example 才是要 commit 的樣板。" >&2
  exit 2
fi
exit 0
